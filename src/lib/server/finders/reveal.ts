// "Reveal email" for one person: finders in order, stop at the first verified address.
// The claim and the saved lookups make sure a double click or a reload never pays twice.
import type { Verification } from '#lib/server/db/schema.js';
import { BudgetError } from '#lib/server/budget.js';
import { FinderError, type EmailFinder, type FinderInput } from './types';

export interface SavedLookup {
	provider: string;
	result: 'found' | 'not_found' | 'error';
	email: string | null;
	verification: Verification | null;
	detail: string | null;
	costUsd: number;
	credits: number;
	runId: string | null;
}

export type RevealOutcome =
	| { status: 'found'; email: string; verification: Verification; source: string }
	| { status: 'not_found' }
	/** Nothing definite yet (a finder failed or was blocked): the person can be tried again. */
	| { status: 'retry'; problem: string };

export interface RevealStore {
	/** Atomically marks the person as searching. 'busy' if a search runs, 'done' if one finished. */
	claim(contactId: number): Promise<'claimed' | 'busy' | 'done'>;
	lookups(contactId: number): Promise<SavedLookup[]>;
	saveLookup(contactId: number, lookup: SavedLookup): Promise<void>;
	finish(contactId: number, outcome: RevealOutcome): Promise<void>;
}

/**
 * A lookup that answered, cost anything, or started an Apify run is final for that provider.
 * Only a free failure (nothing was charged) may be tried again by a later Reveal.
 */
export const isFinal = (l: SavedLookup) =>
	l.result !== 'error' || l.runId !== null || l.costUsd > 0 || l.credits > 0;

const RANK: Record<Verification, number> = { verified: 0, catch_all: 1, unverified: 2, unknown: 3 };

function best(lookups: SavedLookup[], labels: Map<string, string>) {
	const found = lookups
		.filter((l) => l.result === 'found' && l.email && l.verification)
		.sort((a, b) => RANK[a.verification ?? 'unknown'] - RANK[b.verification ?? 'unknown']);
	const top = found[0];
	if (!top?.email || !top.verification) return null;
	return {
		email: top.email,
		verification: top.verification,
		source: top.detail ?? labels.get(top.provider) ?? top.provider
	};
}

export type RevealResult = RevealOutcome | { status: 'busy' } | { status: 'already' };

export async function reveal(
	contactId: number,
	input: FinderInput,
	finders: EmailFinder[],
	store: RevealStore
): Promise<RevealResult> {
	const claim = await store.claim(contactId);
	if (claim === 'busy') return { status: 'busy' };
	if (claim === 'done') return { status: 'already' };

	const labels = new Map(finders.map((f) => [f.name, f.label]));
	const all = await store.lookups(contactId);
	const problems: string[] = [];
	let outcome: RevealOutcome;
	try {
		for (const finder of finders) {
			if (best(all, labels)?.verification === 'verified') break;
			if (all.some((l) => l.provider === finder.name && isFinal(l))) continue;
			if (!finder.isConfigured()) {
				problems.push(`${finder.label} is not connected.`);
				continue;
			}
			let lookup: SavedLookup;
			try {
				const r = await finder.find(input);
				lookup = {
					provider: finder.name,
					result: r.status,
					email: r.status === 'found' ? r.email : null,
					verification: r.status === 'found' ? r.verification : null,
					detail: r.detail ?? null,
					costUsd: r.costUsd,
					credits: r.credits,
					runId: r.runId ?? null
				};
			} catch (e) {
				const message = e instanceof Error ? e.message : String(e);
				problems.push(`${finder.label}: ${message}`);
				// Blocked by the budget guard: nothing was called, so nothing is saved.
				if (e instanceof BudgetError) continue;
				lookup = {
					provider: finder.name,
					result: 'error',
					email: null,
					verification: null,
					detail: message,
					costUsd: e instanceof FinderError ? e.costUsd : 0,
					credits: e instanceof FinderError ? e.credits : 0,
					runId: e instanceof FinderError ? e.runId : null
				};
			}
			await store.saveLookup(contactId, lookup);
			all.push(lookup);
		}
		const top = best(all, labels);
		if (top) outcome = { status: 'found', ...top };
		else if (problems.length > 0) outcome = { status: 'retry', problem: problems.join(' ') };
		else outcome = { status: 'not_found' };
	} catch (e) {
		outcome = { status: 'retry', problem: e instanceof Error ? e.message : String(e) };
	}
	await store.finish(contactId, outcome);
	return outcome;
}
