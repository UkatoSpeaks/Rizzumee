// Apify actors as email finders. Docs: https://docs.apify.com/api/v2 (checked 2026-12-23).
// Every run goes through the budget guard and starts with a maximum charge. Never retried.
import { z } from 'zod';
import type { ApifyUsage, BudgetGuard } from '#lib/server/budget.js';
import {
	cleanError,
	FinderError,
	type EmailFinder,
	type FinderInput,
	type FinderResult
} from './types';

const BASE = 'https://api.apify.com/v2';
const REQUEST_TIMEOUT_MS = 70_000;
/** The actor's own timeout. */
const RUN_TIMEOUT_S = 120;
/** How long we wait for a run before leaving it (it is still capped by its max charge). */
const WAIT_LIMIT_MS = 200_000;
const IN_PROGRESS = new Set(['READY', 'RUNNING', 'TIMING-OUT', 'ABORTING']);

type Fetch = typeof fetch;

export interface ApifyDeps {
	token: string | undefined;
	fetchImpl?: Fetch;
	sleep?: (ms: number) => Promise<void>;
}

async function call(deps: ApifyDeps, path: string, init: RequestInit = {}): Promise<unknown> {
	const token = deps.token ?? '';
	let res: Response;
	try {
		res = await (deps.fetchImpl ?? fetch)(`${BASE}${path}`, {
			...init,
			headers: {
				authorization: `Bearer ${token}`,
				'content-type': 'application/json',
				...init.headers
			},
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
		});
	} catch {
		throw new Error('Apify did not answer.');
	}
	const body = (await res.json().catch(() => null)) as {
		error?: { message?: unknown; type?: unknown };
	} | null;
	if (!res.ok) {
		const msg = typeof body?.error?.message === 'string' ? body.error.message : '';
		throw new Error(`Apify answered ${res.status}${msg ? `: ${cleanError(msg, token)}` : ''}.`);
	}
	return body;
}

const limitsAnswer = z.object({
	data: z.object({ current: z.object({ monthlyUsageUsd: z.number() }) })
});
const runsAnswer = z.object({
	data: z.object({
		items: z.array(z.object({ id: z.string(), usageTotalUsd: z.number().nullable().optional() }))
	})
});
const runAnswer = z.object({
	data: z.object({
		id: z.string(),
		status: z.string(),
		defaultDatasetId: z.string().nullable().optional(),
		usageTotalUsd: z.number().nullable().optional()
	})
});

/** This billing month's real usage and the runs still in progress. Throws if it cannot be read. */
export async function readApifyUsage(deps: ApifyDeps): Promise<ApifyUsage> {
	const limits = limitsAnswer.safeParse(await call(deps, '/users/me/limits'));
	if (!limits.success) throw new Error('Apify’s usage answer was not in the expected shape.');
	const runs = runsAnswer.safeParse(await call(deps, '/actor-runs?status=READY,RUNNING&limit=100'));
	if (!runs.success) throw new Error('Apify’s run list was not in the expected shape.');
	return {
		usedUsd: limits.data.data.current.monthlyUsageUsd,
		running: runs.data.data.items.map((r) => ({ id: r.id, usageUsd: r.usageTotalUsd ?? 0 }))
	};
}

/** Starts one run with a maximum charge, waits for it, and returns its items and real cost. */
export async function runActor(
	deps: ApifyDeps,
	actor: string,
	input: unknown,
	maxChargeUsd: number
): Promise<{ runId: string; costUsd: number; items: unknown[] }> {
	const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
	const q = new URLSearchParams({
		maxTotalChargeUsd: String(maxChargeUsd),
		timeout: String(RUN_TIMEOUT_S),
		waitForFinish: '60'
	});
	let started: unknown;
	try {
		started = await call(deps, `/acts/${actor.replace('/', '~')}/runs?${q}`, {
			method: 'POST',
			body: JSON.stringify(input)
		});
	} catch (e) {
		throw new FinderError(e instanceof Error ? e.message : 'Apify run did not start.');
	}
	const first = runAnswer.safeParse(started);
	if (!first.success) throw new FinderError('Apify’s run answer was not in the expected shape.');
	let run = first.data.data;
	const runId = run.id;
	const t0 = Date.now();
	try {
		// Waiting on the same run is not a retry: no second run is ever started.
		while (IN_PROGRESS.has(run.status) && Date.now() - t0 < WAIT_LIMIT_MS) {
			const next = runAnswer.safeParse(await call(deps, `/actor-runs/${runId}?waitForFinish=60`));
			if (!next.success) break;
			run = next.data.data;
		}
		if (!IN_PROGRESS.has(run.status)) {
			// Costs right after the end can be preliminary; the docs suggest reading again shortly after.
			await sleep(8_000);
			const settled = runAnswer.safeParse(await call(deps, `/actor-runs/${runId}`));
			if (settled.success) run = settled.data.data;
		}
	} catch (e) {
		throw new FinderError(
			`Apify run ${runId}: ${e instanceof Error ? e.message : 'status unknown'}`,
			runId,
			maxChargeUsd
		);
	}
	const costUsd = run.usageTotalUsd ?? 0;
	if (run.status !== 'SUCCEEDED')
		throw new FinderError(
			`Apify run ${runId} ended as ${run.status}.`,
			runId,
			IN_PROGRESS.has(run.status) ? maxChargeUsd : costUsd
		);
	let items: unknown;
	try {
		items = run.defaultDatasetId
			? await call(deps, `/datasets/${run.defaultDatasetId}/items?clean=true&format=json`)
			: [];
	} catch (e) {
		throw new FinderError(
			`Apify run ${runId} finished but its results could not be read: ${e instanceof Error ? e.message : ''}`,
			runId,
			costUsd
		);
	}
	return { runId, costUsd, items: Array.isArray(items) ? items : [] };
}

const loiceRow = z.object({
	email: z.string().nullable().optional(),
	status: z.string(),
	emailStatus: z.string().nullable().optional(),
	message: z.string().nullable().optional()
});
const pndaRow = z.object({
	email: z.string().nullable().optional(),
	status: z.string(),
	reason: z.string().nullable().optional()
});

const validEmail = (e: string | null | undefined) =>
	e && z.email().safeParse(e).success ? e.toLowerCase() : null;

/** loice/email-finder: delivers only verified addresses; catch-all comes back as not_found. */
export function parseLoice(items: unknown[], runId: string, costUsd: number): FinderResult {
	const row = loiceRow.safeParse(items[0]);
	if (!row.success) throw new FinderError('loice returned no result row.', runId, costUsd);
	const { status, email, message } = row.data;
	const found = validEmail(email);
	if (status === 'found' && found)
		return {
			status: 'found',
			email: found,
			verification: 'verified',
			costUsd,
			credits: 0,
			runId,
			detail: 'Apify loice (verified)'
		};
	if (status === 'error')
		throw new FinderError(`loice: ${message ?? 'lookup failed'}`, runId, costUsd);
	return { status: 'not_found', costUsd, credits: 0, runId, detail: `loice: ${status}` };
}

/** pnda/email-finder: found (verified) or catch-all; the free plan stops at 50 people a month. */
export function parsePnda(items: unknown[], runId: string, costUsd: number): FinderResult {
	const rows = items.map((i) => pndaRow.safeParse(i)).filter((r) => r.success);
	if (rows.some((r) => r.data.status === 'free-plan-limit'))
		throw new FinderError('pnda: the free plan limit for this month is reached.', runId, costUsd);
	const row = rows[0]?.data;
	if (!row) throw new FinderError('pnda returned no result row.', runId, costUsd);
	const found = validEmail(row.email);
	if ((row.status === 'found' || row.status === 'catch-all') && found)
		return {
			status: 'found',
			email: found,
			verification: row.status === 'found' ? 'verified' : 'catch_all',
			costUsd,
			credits: 0,
			runId,
			detail: `Apify pnda (${row.status})`
		};
	return { status: 'not_found', costUsd, credits: 0, runId, detail: `pnda: ${row.status}` };
}

function apifyFinder(
	name: string,
	actor: string,
	inputFor: (i: FinderInput) => unknown,
	parse: (items: unknown[], runId: string, costUsd: number) => FinderResult,
	deps: ApifyDeps,
	guard: BudgetGuard
): EmailFinder {
	return {
		name,
		label: `Apify (${actor})`,
		isConfigured: () => Boolean(deps.token),
		find: (input) =>
			guard.apify(async (maxCharge) => {
				const { runId, costUsd, items } = await runActor(deps, actor, inputFor(input), maxCharge);
				return parse(items, runId, costUsd);
			})
	};
}

// One person per run. Input shapes from the actors' Apify Store pages (checked 2026-12-23).
export const loiceFinder = (deps: ApifyDeps, guard: BudgetGuard) =>
	apifyFinder(
		'loice',
		'loice/email-finder',
		(i) => ({ people: [{ fullName: i.fullName, domain: i.domain }], maxItems: 1 }),
		parseLoice,
		deps,
		guard
	);

export const pndaFinder = (deps: ApifyDeps, guard: BudgetGuard) =>
	apifyFinder(
		'pnda',
		'pnda/email-finder',
		(i) => ({ persons: [{ fullName: i.fullName, companyDomain: i.domain }], concurrency: 1 }),
		parsePnda,
		deps,
		guard
	);
