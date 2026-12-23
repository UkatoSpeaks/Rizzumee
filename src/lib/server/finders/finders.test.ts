import { describe, expect, it } from 'vitest';
import {
	apifyLine,
	BUDGET,
	BudgetError,
	createBudgetGuard,
	skrappLine,
	type ApifyUsage
} from '#lib/server/budget.js';
import { parseLoice, parsePnda, readApifyUsage, runActor, loiceFinder } from './apify';
import { isFinal, reveal, type RevealStore, type SavedLookup } from './reveal';
import { findOnSite, siteFinder } from './site';
import { readSkrappUsed, skrappFinder } from './skrapp';
import { FinderError, type EmailFinder, type FinderResult } from './types';

const guardWith = (
	usage: () => Promise<ApifyUsage>,
	skrapp: () => Promise<number> = async () => 0
) => createBudgetGuard({ apifyUsage: usage, skrappUsed: skrapp });

describe('budget guard: Apify', () => {
	it('runs when usage plus the run cap stays within $4.50, and passes the $0.02 cap', async () => {
		const g = guardWith(async () => ({ usedUsd: 4.48, running: [] }));
		let cap = 0;
		await g.apify(async (max) => (cap = max));
		expect(cap).toBe(0.02);
	});

	it('stops at $4.50: no run once one more could pass it', async () => {
		let ran = false;
		const g = guardWith(async () => ({ usedUsd: 4.49, running: [] }));
		await expect(g.apify(async () => (ran = true))).rejects.toThrow(/\$4\.49 of \$4\.50/);
		expect(ran).toBe(false);
	});

	it('counts runs still in progress at least at their cap, and refuses a second run', async () => {
		let ran = false;
		const g = guardWith(async () => ({ usedUsd: 1, running: [{ id: 'r1', usageUsd: 0 }] }));
		await expect(g.apify(async () => (ran = true))).rejects.toThrow(/still in progress/);
		expect(ran).toBe(false);
		expect(apifyLine({ usedUsd: 0.38, running: [{ id: 'r', usageUsd: 0 }] }).text).toBe(
			'Apify: $0.40 of $4.50 used'
		);
	});

	it('does not run when usage cannot be read', async () => {
		let ran = false;
		const g = guardWith(async () => Promise.reject(new Error('Apify answered 500.')));
		await expect(g.apify(async () => (ran = true))).rejects.toThrow(
			/usage could not be read, so nothing was run/
		);
		const nan = guardWith(async () => ({ usedUsd: Number.NaN, running: [] }));
		await expect(nan.apify(async () => (ran = true))).rejects.toThrow(BudgetError);
		expect(ran).toBe(false);
	});

	it('allows one run at a time, even on a double click', async () => {
		let release = () => {};
		const g = guardWith(async () => ({ usedUsd: 0, running: [] }));
		const first = g.apify(() => new Promise<void>((r) => (release = r)));
		await expect(g.apify(async () => {})).rejects.toThrow(/Another Apify lookup/);
		await new Promise((r) => setTimeout(r, 0));
		release();
		await first;
		await expect(g.apify(async () => 'ok')).resolves.toBe('ok');
	});

	it('warns at 80%', () => {
		expect(apifyLine({ usedUsd: 3.59, running: [] }).warn).toBe(false);
		expect(apifyLine({ usedUsd: 3.6, running: [] }).warn).toBe(true);
		expect(apifyLine(new Error('down')).warn).toBe(true);
	});
});

describe('budget guard: Skrapp', () => {
	it('stops at 50 credits a month and warns at 40', async () => {
		let ran = false;
		const g = guardWith(
			async () => ({ usedUsd: 0, running: [] }),
			async () => 50
		);
		await expect(g.skrapp(async () => (ran = true))).rejects.toThrow(/all 50 credits/);
		expect(ran).toBe(false);
		const ok = guardWith(
			async () => ({ usedUsd: 0, running: [] }),
			async () => 49
		);
		await expect(ok.skrapp(async () => 'ran')).resolves.toBe('ran');
		expect(skrappLine(40)).toEqual({
			name: 'Skrapp',
			text: 'Skrapp: 10 of 50 credits left',
			warn: true,
			error: null
		});
		expect(BUDGET.skrappMonthlyCredits).toBe(50);
	});

	it('does not search when credits cannot be read', async () => {
		const g = guardWith(
			async () => ({ usedUsd: 0, running: [] }),
			async () => Promise.reject(new Error('403'))
		);
		await expect(g.skrapp(async () => 'ran')).rejects.toThrow(/could not be read/);
	});
});

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('Skrapp finder', () => {
	const free = guardWith(async () => ({ usedUsd: 0, running: [] }));

	it('labels valid as verified, catch-all as catch-all and unknown as not verified', async () => {
		for (const [status, label] of [
			['valid', 'verified'],
			['catch-all', 'catch_all'],
			['unknown', 'unverified']
		]) {
			const f = skrappFinder('k', free, async () =>
				json({ email: 'Asha@Acme.ai', quality: { status } })
			);
			const r = await f.find({ fullName: 'Asha Rao', domain: 'acme.ai', siteEmails: [] });
			expect(r).toMatchObject({
				status: 'found',
				email: 'asha@acme.ai',
				verification: label,
				credits: 1
			});
		}
	});

	it('treats 404 as a free "not found" and sends the key only in the header', async () => {
		let seen: { url: string; key: string | null } | null = null;
		const f = skrappFinder('secret', free, (async (url: string, init?: RequestInit) => {
			seen = { url, key: new Headers(init?.headers).get('x-access-key') };
			return json({ status: '404', message: 'Not found' }, 404);
		}) as typeof fetch);
		const r = await f.find({ fullName: 'Asha Rao', domain: 'acme.ai', siteEmails: [] });
		expect(r).toEqual({ status: 'not_found', costUsd: 0, credits: 0 });
		expect(seen).toEqual({
			url: 'https://api.skrapp.io/api/v3/people/email?fullName=Asha+Rao&domain=acme.ai',
			key: 'secret'
		});
	});

	it('says when the free plan blocks the API, without leaking the key', async () => {
		const f = skrappFinder('secret', free, async () =>
			json({ message: 'Forbidden for secret' }, 403)
		);
		const run = f.find({ fullName: 'Asha Rao', domain: 'acme.ai', siteEmails: [] });
		await expect(run).rejects.toThrow(/free plan may not allow/);
		await expect(run).rejects.not.toThrow(/secret/);
	});

	it('reads used credits from the account', async () => {
		const used = await readSkrappUsed('k', async () =>
			json({ credit: { email: { quota: 150, used: 12 } } })
		);
		expect(used).toBe(12);
	});
});

describe('Apify', () => {
	/** A fake Apify API: records calls and answers by path. */
	function fakeApify(routes: Record<string, unknown>) {
		const calls: string[] = [];
		const fetchImpl = (async (url: string, init?: RequestInit) => {
			const path = url.replace('https://api.apify.com/v2', '');
			calls.push(`${init?.method ?? 'GET'} ${path}`);
			const key = Object.keys(routes).find((k) => path.startsWith(k));
			if (!key) return json({ error: { message: 'no route' } }, 404);
			return json(routes[key]);
		}) as typeof fetch;
		return { calls, deps: { token: 't', fetchImpl, sleep: async () => {} } };
	}

	it('reads monthly usage and runs in progress', async () => {
		const { deps } = fakeApify({
			'/users/me/limits': { data: { current: { monthlyUsageUsd: 0.4 } } },
			'/actor-runs?status=READY,RUNNING': { data: { items: [{ id: 'a', usageTotalUsd: 0.01 }] } }
		});
		expect(await readApifyUsage(deps)).toEqual({
			usedUsd: 0.4,
			running: [{ id: 'a', usageUsd: 0.01 }]
		});
	});

	it('starts exactly one run with the max charge, waits, and reads the real cost', async () => {
		const { calls, deps } = fakeApify({
			'/acts/loice~email-finder/runs': { data: { id: 'r1', status: 'RUNNING' } },
			'/actor-runs/r1': {
				data: { id: 'r1', status: 'SUCCEEDED', defaultDatasetId: 'd1', usageTotalUsd: 0.005 }
			},
			'/datasets/d1/items': [{ status: 'found', email: 'asha@acme.ai', emailStatus: 'valid' }]
		});
		const out = await runActor(deps, 'loice/email-finder', {}, 0.02);
		expect(out).toMatchObject({ runId: 'r1', costUsd: 0.005 });
		expect(calls.filter((c) => c.startsWith('POST'))).toEqual([
			'POST /acts/loice~email-finder/runs?maxTotalChargeUsd=0.02&timeout=120&waitForFinish=60'
		]);
	});

	it('a failed run names its run id and cost, so it is never run again', async () => {
		const { deps } = fakeApify({
			'/acts/pnda~email-finder/runs': {
				data: { id: 'r2', status: 'FAILED', usageTotalUsd: 0.005 }
			},
			'/actor-runs/r2': { data: { id: 'r2', status: 'FAILED', usageTotalUsd: 0.005 } }
		});
		const err = await runActor(deps, 'pnda/email-finder', {}, 0.02).catch((e: unknown) => e);
		expect(err).toBeInstanceOf(FinderError);
		expect(err).toMatchObject({ runId: 'r2', costUsd: 0.005 });
	});

	it('maps loice and pnda answers to the right labels', () => {
		expect(parseLoice([{ status: 'found', email: 'a@x.io' }], 'r', 0.005)).toMatchObject({
			status: 'found',
			verification: 'verified'
		});
		expect(parseLoice([{ status: 'not_found' }], 'r', 0)).toMatchObject({ status: 'not_found' });
		expect(parsePnda([{ status: 'catch-all', email: 'a@x.io' }], 'r', 0.005)).toMatchObject({
			status: 'found',
			verification: 'catch_all'
		});
		expect(parsePnda([{ status: 'unknown', email: 'a@x.io' }], 'r', 0.005)).toMatchObject({
			status: 'not_found'
		});
		expect(() => parsePnda([{ status: 'free-plan-limit' }], 'r', 0)).toThrow(/free plan limit/);
	});

	it('never starts a run when the guard blocks it', async () => {
		const { calls, deps } = fakeApify({});
		const g = guardWith(async () => ({ usedUsd: 4.5, running: [] }));
		await expect(
			loiceFinder(deps, g).find({ fullName: 'A B', domain: 'x.io', siteEmails: [] })
		).rejects.toThrow(BudgetError);
		expect(calls).toEqual([]);
	});
});

describe('site finder', () => {
	it('finds a printed address that matches the name, on the startup’s own domain only', async () => {
		const input = {
			fullName: 'Asha Rao',
			domain: 'acme.ai',
			siteEmails: ['hello@acme.ai', 'asha@gmail.com', 'Asha.Rao@acme.ai']
		};
		expect(findOnSite(input)).toBe('asha.rao@acme.ai');
		expect(findOnSite({ ...input, siteEmails: ['hello@acme.ai', 'asha@other.com'] })).toBeNull();
		expect(await siteFinder.find(input)).toMatchObject({ verification: 'verified', costUsd: 0 });
	});
});

/** A reveal store in memory, with the same claim rule as the database. */
function memoryStore(status: 'hidden' | 'searching' | 'found' = 'hidden') {
	const saved: SavedLookup[] = [];
	let state: string = status;
	const store: RevealStore & { state: () => string; saved: SavedLookup[] } = {
		saved,
		state: () => state,
		async claim() {
			if (state === 'hidden') {
				state = 'searching';
				return 'claimed';
			}
			return state === 'searching' ? 'busy' : 'done';
		},
		async lookups() {
			return [...saved];
		},
		async saveLookup(_id, l) {
			saved.push(l);
		},
		async finish(_id, o) {
			state = o.status === 'retry' ? 'hidden' : o.status;
		}
	};
	return store;
}

function fakeFinder(name: string, answers: (FinderResult | Error)[]) {
	let calls = 0;
	const finder: EmailFinder = {
		name,
		label: name,
		isConfigured: () => true,
		async find() {
			calls++;
			const a = answers.shift();
			if (!a) throw new Error('no more answers');
			if (a instanceof Error) throw a;
			return a;
		}
	};
	return { finder, calls: () => calls };
}

const input = { fullName: 'Asha Rao', domain: 'acme.ai', siteEmails: [] };
const found = (
	verification: 'verified' | 'catch_all' | 'unverified',
	cost = 0.005
): FinderResult => ({
	status: 'found',
	email: 'asha@acme.ai',
	verification,
	costUsd: cost,
	credits: 0,
	runId: 'r'
});
const none: FinderResult = { status: 'not_found', costUsd: 0, credits: 0 };

describe('reveal', () => {
	it('stops at the first verified email', async () => {
		const a = fakeFinder('skrapp', [none]);
		const b = fakeFinder('loice', [found('verified')]);
		const c = fakeFinder('pnda', [found('verified')]);
		const store = memoryStore();
		const r = await reveal(1, input, [a.finder, b.finder, c.finder], store);
		expect(r).toMatchObject({ status: 'found', verification: 'verified' });
		expect(c.calls()).toBe(0);
		expect(store.state()).toBe('found');
	});

	it('keeps looking past a catch-all, and shows the catch-all if nothing better turns up', async () => {
		const a = fakeFinder('skrapp', [found('catch_all', 0)]);
		const b = fakeFinder('loice', [none]);
		const r = await reveal(1, input, [a.finder, b.finder], memoryStore());
		expect(b.calls()).toBe(1);
		expect(r).toMatchObject({ status: 'found', verification: 'catch_all' });
	});

	it('a double click charges once: the second click finds the search running', async () => {
		let release: (r: FinderResult) => void = () => {};
		const slow: EmailFinder = {
			name: 'loice',
			label: 'loice',
			isConfigured: () => true,
			find: () => new Promise((r) => (release = r))
		};
		const store = memoryStore();
		const first = reveal(1, input, [slow], store);
		expect(await reveal(1, input, [slow], store)).toEqual({ status: 'busy' });
		await new Promise((r) => setTimeout(r, 0));
		release(found('verified'));
		await first;
		// A reload after it finished: nothing runs again.
		expect(await reveal(1, input, [slow], store)).toEqual({ status: 'already' });
		expect(store.saved).toHaveLength(1);
	});

	it('never pays the same provider twice for a person, even after a failed run', async () => {
		const store = memoryStore();
		const loice = fakeFinder('loice', [new FinderError('run ended as TIMED-OUT', 'r9', 0.02)]);
		const first = await reveal(1, input, [loice.finder], store);
		expect(first.status).toBe('retry');
		expect(store.state()).toBe('hidden');
		const again = fakeFinder('loice', [found('verified')]);
		const pnda = fakeFinder('pnda', [found('verified')]);
		await reveal(1, input, [again.finder, pnda.finder], store);
		expect(again.calls()).toBe(0);
		expect(pnda.calls()).toBe(1);
	});

	it('saves "not found" too, so it is not looked up again', async () => {
		const store = memoryStore();
		const a = fakeFinder('skrapp', [none]);
		expect(await reveal(1, input, [a.finder], store)).toEqual({ status: 'not_found' });
		expect(store.saved[0]).toMatchObject({ provider: 'skrapp', result: 'not_found' });
		expect(isFinal(store.saved[0])).toBe(true);
	});

	it('Get email on Check emails after a search on the startup page calls no finder', async () => {
		const store = memoryStore();
		const first = fakeFinder('skrapp', [none]);
		await reveal(1, input, [first.finder], store);
		const later = fakeFinder('skrapp', [found('verified')]);
		const loice = fakeFinder('loice', [found('verified')]);
		expect(await reveal(1, input, [later.finder, loice.finder], store)).toEqual({
			status: 'already'
		});
		expect(later.calls() + loice.calls()).toBe(0);
		expect(store.saved).toHaveLength(1);
	});

	it('a budget block saves nothing and lets the person be tried later', async () => {
		const store = memoryStore();
		const a = fakeFinder('loice', [new BudgetError('Apify: $4.49 of $4.50 used')]);
		const r = await reveal(1, input, [a.finder], store);
		expect(r).toMatchObject({ status: 'retry' });
		expect(store.saved).toHaveLength(0);
		expect(store.state()).toBe('hidden');
	});

	it('a free failure (nothing charged) can be retried', () => {
		const base = {
			provider: 'skrapp',
			email: null,
			verification: null,
			detail: null,
			costUsd: 0,
			credits: 0,
			runId: null
		};
		expect(isFinal({ ...base, result: 'error' })).toBe(false);
		expect(isFinal({ ...base, result: 'error', credits: 1 })).toBe(true);
	});

	it('never shows a non-verified email as verified', async () => {
		const a = fakeFinder('skrapp', [found('unverified', 0)]);
		const r = await reveal(1, input, [a.finder], memoryStore());
		expect(r).toMatchObject({ status: 'found', verification: 'unverified' });
	});
});
