// Wires the finders to the budget guard, the real APIs and the database.
import { and, eq, gte, lt, ne, or, sql, sum } from 'drizzle-orm';
import { config } from '#lib/server/config.js';
import { db } from '#lib/server/db/index.js';
import { contacts, finderLookups, startups } from '#lib/server/db/schema.js';
import { getSettingsRow } from '#lib/server/db/queries.js';
import { apifyLine, createBudgetGuard, skrappLine, type BudgetLine } from '#lib/server/budget.js';
import { loiceFinder, pndaFinder, readApifyUsage, type ApifyDeps } from './apify';
import { reveal, type RevealResult, type RevealStore } from './reveal';
import { siteFinder } from './site';
import { readSkrappUsed, skrappFinder } from './skrapp';
import type { EmailFinder } from './types';

const apifyDeps: ApifyDeps = { token: config.apifyToken };

function monthStart(now = new Date()): Date {
	return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Credits our own lookups spent at Skrapp this month. */
async function skrappSpentHere(): Promise<number> {
	const [row] = await db
		.select({ n: sum(finderLookups.credits) })
		.from(finderLookups)
		.where(and(eq(finderLookups.provider, 'skrapp'), gte(finderLookups.createdAt, monthStart())));
	return Number(row?.n ?? 0);
}

/** The higher of Skrapp's own count and ours, so neither side's miss lets us overspend. */
async function skrappUsed(): Promise<number> {
	if (!config.skrappKey) throw new Error('SKRAPP_API_KEY is not set.');
	const [theirs, ours] = await Promise.all([readSkrappUsed(config.skrappKey), skrappSpentHere()]);
	return Math.max(theirs, ours);
}

// One guard for the whole server, so "one run at a time" holds across requests.
const guard = createBudgetGuard({
	apifyUsage: () => readApifyUsage(apifyDeps),
	skrappUsed
});

/** In the order they are tried. */
export const ALL_FINDERS: EmailFinder[] = [
	siteFinder,
	skrappFinder(config.skrappKey, guard),
	loiceFinder(apifyDeps, guard),
	pndaFinder(apifyDeps, guard)
];

export async function activeFinders(): Promise<EmailFinder[]> {
	const off = new Set((await getSettingsRow()).disabledFinders);
	return ALL_FINDERS.filter((f) => !off.has(f.name));
}

/** A search older than this is treated as dead (the app was closed mid-search). */
const STALE_SEARCH = sql`now() - interval '10 minutes'`;

const store: RevealStore = {
	async claim(contactId) {
		const won = await db
			.update(contacts)
			.set({ revealStatus: 'searching', revealStartedAt: new Date(), revealError: null })
			.where(
				and(
					eq(contacts.id, contactId),
					or(
						eq(contacts.revealStatus, 'hidden'),
						and(eq(contacts.revealStatus, 'searching'), lt(contacts.revealStartedAt, STALE_SEARCH))
					)
				)
			)
			.returning({ id: contacts.id });
		if (won.length > 0) return 'claimed';
		const [row] = await db
			.select({ s: contacts.revealStatus })
			.from(contacts)
			.where(eq(contacts.id, contactId));
		return row?.s === 'searching' ? 'busy' : 'done';
	},
	async lookups(contactId) {
		return db
			.select({
				provider: finderLookups.provider,
				result: finderLookups.result,
				email: finderLookups.email,
				verification: finderLookups.verification,
				detail: finderLookups.detail,
				costUsd: finderLookups.costUsd,
				credits: finderLookups.credits,
				runId: finderLookups.runId
			})
			.from(finderLookups)
			.where(eq(finderLookups.contactId, contactId));
	},
	async saveLookup(contactId, l) {
		await db.insert(finderLookups).values({ contactId, ...l });
	},
	async finish(contactId, o) {
		await db
			.update(contacts)
			.set(
				o.status === 'found'
					? {
							revealStatus: 'found',
							email: o.email,
							verification: o.verification,
							emailSource: o.source,
							revealError: null
						}
					: o.status === 'not_found'
						? { revealStatus: 'not_found', revealError: null }
						: { revealStatus: 'hidden', revealError: o.problem }
			)
			.where(eq(contacts.id, contactId));
	}
};

export class RevealError extends Error {}

export type RevealReply = RevealResult | { status: 'confirm'; message: string };

/** Reveal for one person. A second person at the same company needs `confirmSecond`. */
export async function revealEmail(contactId: number, confirmSecond: boolean): Promise<RevealReply> {
	const [row] = await db
		.select({ contact: contacts, startup: startups })
		.from(contacts)
		.innerJoin(startups, eq(contacts.startupId, startups.id))
		.where(eq(contacts.id, contactId));
	if (!row) throw new RevealError('That person no longer exists.');
	const { contact, startup } = row;
	if (startup.status === 'new' || startup.status === 'skipped')
		throw new RevealError('Keep the startup first. Credits are only spent on startups you keep.');
	if (!startup.domain) throw new RevealError('Add the startup’s website first.');
	if (contact.name.trim().split(/\s+/).length < 2)
		throw new RevealError('Add the person’s full name first. Finders need a first and last name.');

	if (contact.revealStatus === 'hidden' && !confirmSecond) {
		const others = await db
			.select({ name: contacts.name })
			.from(contacts)
			.where(
				and(
					eq(contacts.startupId, startup.id),
					ne(contacts.id, contactId),
					ne(contacts.revealStatus, 'hidden')
				)
			);
		if (others.length > 0)
			return {
				status: 'confirm',
				message: `You already revealed ${others.map((o) => o.name).join(', ')} at ${startup.name}. Reveal ${contact.name} too? It may use credits.`
			};
	}

	return reveal(
		contactId,
		{ fullName: contact.name, domain: startup.domain, siteEmails: startup.siteEmails },
		await activeFinders(),
		store
	);
}

/** Budget lines for Stats and Settings. Reads live figures; a failure is shown, not hidden. */
export async function budgetLines(): Promise<BudgetLine[]> {
	const lines: BudgetLine[] = [];
	if (config.apifyToken)
		lines.push(apifyLine(await readApifyUsage(apifyDeps).catch((e: Error) => e)));
	if (config.skrappKey) lines.push(skrappLine(await skrappUsed().catch((e: Error) => e)));
	return lines;
}
