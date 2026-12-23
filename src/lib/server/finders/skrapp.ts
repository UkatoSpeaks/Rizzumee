// Skrapp email finder. Docs: https://skrapp.io/api (checked 2026-12-23).
// On the free plan every answer with an address costs 1 credit (no refunds); "not found" is free.
import { z } from 'zod';
import type { BudgetGuard } from '#lib/server/budget.js';
import { cleanError, FinderError, type EmailFinder, type FinderResult } from './types';

const BASE = 'https://api.skrapp.io';
const TIMEOUT_MS = 20_000;

const findAnswer = z.object({
	email: z.email(),
	quality: z.object({ status: z.string().optional() }).optional()
});

const accountAnswer = z.object({
	credit: z.object({ email: z.object({ quota: z.number(), used: z.number() }) })
});

type Fetch = typeof fetch;

async function get(url: string, key: string, fetchImpl: Fetch): Promise<Response> {
	try {
		return await fetchImpl(url, {
			headers: { 'X-Access-Key': key, accept: 'application/json' },
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
	} catch {
		throw new FinderError(`Skrapp did not answer within ${TIMEOUT_MS / 1000}s.`);
	}
}

async function problem(res: Response, key: string): Promise<string> {
	const body = (await res.json().catch(() => null)) as {
		message?: unknown;
		email_limit_exeeded?: unknown;
	} | null;
	if (body?.email_limit_exeeded) return 'Skrapp says your email credits are used up.';
	const msg = typeof body?.message === 'string' ? cleanError(body.message, key) : '';
	if (res.status === 403)
		return `Skrapp refused the request (403${msg ? `: ${msg}` : ''}). The free plan may not allow API searches.`;
	return `Skrapp answered ${res.status}${msg ? `: ${msg}` : ''}.`;
}

/** Credits used on the Skrapp account in its current period. */
export async function readSkrappUsed(key: string, fetchImpl: Fetch = fetch): Promise<number> {
	const res = await get(`${BASE}/api/v2/account`, key, fetchImpl);
	if (!res.ok) throw new Error(await problem(res, key));
	const parsed = accountAnswer.safeParse(await res.json().catch(() => null));
	if (!parsed.success) throw new Error('Skrapp’s account answer was not in the expected shape.');
	return parsed.data.credit.email.used;
}

export function skrappFinder(
	key: string | undefined,
	guard: BudgetGuard,
	fetchImpl: Fetch = fetch
): EmailFinder {
	return {
		name: 'skrapp',
		label: 'Skrapp',
		isConfigured: () => Boolean(key),
		find: (input) =>
			guard.skrapp(async (): Promise<FinderResult> => {
				const k = key ?? '';
				const q = new URLSearchParams({ fullName: input.fullName, domain: input.domain });
				const res = await get(`${BASE}/api/v3/people/email?${q}`, k, fetchImpl);
				if (res.status === 404) return { status: 'not_found', costUsd: 0, credits: 0 };
				if (!res.ok) throw new FinderError(await problem(res, k));
				const parsed = findAnswer.safeParse(await res.json().catch(() => null));
				// A 200 is charged even when the body is odd, so the credit is still counted.
				if (!parsed.success)
					throw new FinderError('Skrapp’s answer was not in the expected shape.', null, 0, 1);
				const status = parsed.data.quality?.status;
				if (status === 'invalid')
					return { status: 'not_found', costUsd: 0, credits: 1, detail: 'Skrapp: address invalid' };
				return {
					status: 'found',
					email: parsed.data.email.toLowerCase(),
					verification:
						status === 'valid' ? 'verified' : status === 'catch-all' ? 'catch_all' : 'unverified',
					costUsd: 0,
					credits: 1,
					detail: `Skrapp (${status ?? 'no status'})`
				};
			})
	};
}
