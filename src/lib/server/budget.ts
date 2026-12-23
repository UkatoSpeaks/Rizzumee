// The one door for every call that could cost money. When it cannot confirm budget is left, it blocks.

/** Fixed in code on purpose: these are not settings. Change them only by editing this file. */
export const BUDGET = {
	/** Hard stop for Apify per billing month, in US dollars. */
	apifyMonthlyCapUsd: 4.5,
	/** Every Apify run is started with this maximum charge. */
	apifyRunMaxUsd: 0.02,
	/** Skrapp credits per month. */
	skrappMonthlyCredits: 50,
	/** Show a warning once this share of a budget is used. */
	warnAt: 0.8
} as const;

export class BudgetError extends Error {}

export interface ApifyUsage {
	/** This billing month's usage, read from Apify. */
	usedUsd: number;
	/** Runs still in progress on the account, with what they have cost so far. */
	running: { id: string; usageUsd: number }[];
}

export interface BudgetDeps {
	/** Throws when Apify does not answer. */
	apifyUsage(): Promise<ApifyUsage>;
	/** Skrapp credits used this month. Throws when it cannot be read. */
	skrappUsed(): Promise<number>;
}

const why = (e: unknown) => (e instanceof Error ? e.message : String(e));
const cents = (usd: number) => Math.round(usd * 10_000);
export const usd = (n: number) => `$${n.toFixed(2)}`;

function checkUsage(u: ApifyUsage): ApifyUsage {
	const ok =
		Number.isFinite(u.usedUsd) &&
		u.usedUsd >= 0 &&
		u.running.every((r) => Number.isFinite(r.usageUsd) && r.usageUsd >= 0);
	if (!ok) throw new Error('Apify returned a usage figure that is not a number.');
	return u;
}

/** What a run still in progress may cost: at least its cap, since it is not finished. */
const committed = (u: ApifyUsage) =>
	u.usedUsd + u.running.reduce((n, r) => n + Math.max(r.usageUsd, BUDGET.apifyRunMaxUsd), 0);

export function createBudgetGuard(deps: BudgetDeps) {
	let apifyBusy = false;
	let skrappBusy = false;

	return {
		/**
		 * Runs one Apify actor run, one at a time, only when this month's real usage plus runs in
		 * progress plus this run's maximum charge stays within the cap. `run` gets the max charge.
		 */
		async apify<T>(run: (maxChargeUsd: number) => Promise<T>): Promise<T> {
			if (apifyBusy) throw new BudgetError('Another Apify lookup is running. Wait for it to end.');
			apifyBusy = true;
			try {
				let usage: ApifyUsage;
				try {
					usage = checkUsage(await deps.apifyUsage());
				} catch (e) {
					throw new BudgetError(`Apify usage could not be read, so nothing was run. ${why(e)}`);
				}
				if (usage.running.length > 0)
					throw new BudgetError(
						'An Apify run is still in progress. Rizzume runs one at a time, so try again when it ends.'
					);
				const after = committed(usage) + BUDGET.apifyRunMaxUsd;
				if (cents(after) > cents(BUDGET.apifyMonthlyCapUsd))
					throw new BudgetError(
						`Apify: ${usd(committed(usage))} of ${usd(BUDGET.apifyMonthlyCapUsd)} used this month. One more lookup could pass the limit, so it was not run.`
					);
				return await run(BUDGET.apifyRunMaxUsd);
			} finally {
				apifyBusy = false;
			}
		},

		/** Runs one Skrapp search only while fewer than 50 credits are used this month. */
		async skrapp<T>(run: () => Promise<T>): Promise<T> {
			if (skrappBusy)
				throw new BudgetError('Another Skrapp search is running. Wait for it to end.');
			skrappBusy = true;
			try {
				let used: number;
				try {
					used = await deps.skrappUsed();
				} catch (e) {
					throw new BudgetError(
						`Skrapp credits could not be read, so nothing was searched. ${why(e)}`
					);
				}
				if (!Number.isFinite(used) || used < 0)
					throw new BudgetError('Skrapp returned a credit count that is not a number.');
				if (used >= BUDGET.skrappMonthlyCredits)
					throw new BudgetError(
						`Skrapp: all ${BUDGET.skrappMonthlyCredits} credits for this month are used.`
					);
				return await run();
			} finally {
				skrappBusy = false;
			}
		}
	};
}
export type BudgetGuard = ReturnType<typeof createBudgetGuard>;

export interface BudgetLine {
	name: string;
	/** "Apify: $0.40 of $4.50 used" */
	text: string;
	warn: boolean;
	/** Set when the figure could not be read. */
	error: string | null;
}

export function apifyLine(u: ApifyUsage | Error): BudgetLine {
	if (u instanceof Error)
		return { name: 'Apify', text: 'Apify: usage unknown', warn: true, error: u.message };
	const used = committed(u);
	return {
		name: 'Apify',
		text: `Apify: ${usd(used)} of ${usd(BUDGET.apifyMonthlyCapUsd)} used`,
		warn: used >= BUDGET.apifyMonthlyCapUsd * BUDGET.warnAt,
		error: null
	};
}

export function skrappLine(used: number | Error): BudgetLine {
	if (used instanceof Error)
		return { name: 'Skrapp', text: 'Skrapp: credits unknown', warn: true, error: used.message };
	const left = Math.max(0, BUDGET.skrappMonthlyCredits - used);
	return {
		name: 'Skrapp',
		text: `Skrapp: ${left} of ${BUDGET.skrappMonthlyCredits} credits left`,
		warn: used >= BUDGET.skrappMonthlyCredits * BUDGET.warnAt,
		error: null
	};
}
