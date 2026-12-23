// Wires discovery to the real feeds, AI and database, and keeps research within 8 startups a day.
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, ne, or } from 'drizzle-orm';
import { extractFunding } from '#lib/server/ai/index.js';
import { config } from '#lib/server/config.js';
import { db } from '#lib/server/db/index.js';
import { feedItems, startups } from '#lib/server/db/schema.js';
import { addPeople, getSettingsRow, saveSettings } from '#lib/server/db/queries.js';
import { kolkataDayStart } from '#lib/server/mail/limit.js';
import { calculateScore } from '#lib/server/pipeline/score.js';
import { createFetcher } from '#lib/server/research/fetch.js';
import { researchExisting } from '#lib/server/research/index.js';
import { discover, type Deal, type DiscoverSummary } from './discover';

export const MAX_RESEARCH_PER_DAY = 8;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

async function saveDeal(d: Deal): Promise<'added' | 'merged'> {
	return db.transaction(async (tx) => {
		const [old] = await tx
			.select()
			.from(startups)
			.where(
				or(eq(startups.nameKey, d.nameKey), d.domain ? eq(startups.domain, d.domain) : undefined)
			);
		const { founders, ...fields } = d;
		let id: number;
		if (!old) {
			[{ id }] = await tx.insert(startups).values(fields).returning({ id: startups.id });
		} else {
			id = old.id;
			// A website another row already has is left off, so two rows never claim one domain.
			const domainFree =
				d.domain &&
				!old.domain &&
				(
					await tx
						.select({ id: startups.id })
						.from(startups)
						.where(and(eq(startups.domain, d.domain), ne(startups.id, old.id)))
				).length === 0;
			const round = old.round ?? d.round;
			const fundedAt = old.fundedAt && old.fundedAt < d.fundedAt ? old.fundedAt : d.fundedAt;
			await tx
				.update(startups)
				.set({
					domain: domainFree ? d.domain : old.domain,
					linkedinUrl: old.linkedinUrl ?? d.linkedinUrl,
					round,
					amountUsd: old.amountUsd ?? d.amountUsd,
					amountText: old.amountText ?? d.amountText,
					fundedAt,
					sourceUrl: old.sourceUrl ?? d.sourceUrl,
					// Research scores from the site; before it, the score comes from round and date.
					...(old.researchedAt
						? {}
						: (({ score, reasons }) => ({ score, scoreReasons: reasons }))(
								calculateScore(
									{
										isAiProduct: null,
										isB2bSaas: null,
										teamSize: null,
										hiring: null,
										remote: null,
										round,
										fundedAt
									},
									new Date()
								)
							))
				})
				.where(eq(startups.id, id));
		}
		await addPeople(tx, id, founders, 'article');
		return old ? 'merged' : 'added';
	});
}

function deps() {
	const fetcher = createFetcher();
	return {
		getFeed: async (url: string) => (await fetcher.getPage(url, 'feed')).html,
		getArticle: async (url: string) => (await fetcher.getPage(url)).html,
		extract: extractFunding,
		async seen(urls: string[]) {
			if (urls.length === 0) return new Set<string>();
			const rows = await db
				.select({ url: feedItems.url })
				.from(feedItems)
				.where(inArray(feedItems.url, urls));
			return new Set(rows.map((r) => r.url));
		},
		async markSeen(rows: { url: string; feed: string; outcome: string }[]) {
			if (rows.length) await db.insert(feedItems).values(rows).onConflictDoNothing();
		},
		saveDeal,
		now: () => new Date()
	};
}

async function researchedToday(): Promise<number> {
	const [row] = await db
		.select({ n: count() })
		.from(startups)
		.where(gte(startups.researchedAt, kolkataDayStart(new Date())));
	return row?.n ?? 0;
}

/** Researches the best new startups with a website, up to 8 a day in total. */
export async function researchQueue(): Promise<number> {
	const left = MAX_RESEARCH_PER_DAY - (await researchedToday());
	if (left <= 0) return 0;
	const next = await db
		.select({ id: startups.id })
		.from(startups)
		.where(
			and(
				eq(startups.status, 'new'),
				isNull(startups.researchedAt),
				isNotNull(startups.domain),
				eq(startups.isSample, false)
			)
		)
		.orderBy(desc(startups.score), desc(startups.fundedAt), asc(startups.id))
		.limit(left);
	for (const { id } of next) {
		try {
			await researchExisting(id);
		} catch (e) {
			console.error(`[research] startup ${id}:`, e instanceof Error ? e.message : e);
		}
	}
	return next.length;
}

export interface DiscoveryState {
	running: boolean;
	researching: boolean;
	lastCheckedAt: string | null;
	last: DiscoverSummary | null;
	error: string | null;
}

// One run at a time for the whole server.
const state: Omit<DiscoveryState, 'lastCheckedAt'> = {
	running: false,
	researching: false,
	last: null,
	error: null
};

export async function discoveryState(): Promise<DiscoveryState> {
	const s = await getSettingsRow();
	return { ...state, lastCheckedAt: s.lastFeedCheckAt?.toISOString() ?? null };
}

/** Checks the feeds now, then researches in the background. Returns when the feeds are done. */
export async function findNewStartups(): Promise<DiscoverSummary> {
	if (state.running) throw new Error('Already checking the feeds.');
	state.running = true;
	state.error = null;
	try {
		const summary = await discover(deps());
		await saveSettings({ lastFeedCheckAt: new Date() });
		state.last = summary;
		if (!state.researching) {
			state.researching = true;
			void researchQueue()
				.catch((e: unknown) => (state.error = e instanceof Error ? e.message : String(e)))
				.finally(() => (state.researching = false));
		}
		return summary;
	} catch (e) {
		state.error = e instanceof Error ? e.message : String(e);
		throw e;
	} finally {
		state.running = false;
	}
}

/** On app open: checks the feeds if the last check was over 6 hours ago. Never blocks the page. */
export async function maybeFindNewStartups(): Promise<void> {
	if (!config.autoDiscover || state.running) return;
	const last = (await getSettingsRow()).lastFeedCheckAt;
	if (last && Date.now() - last.getTime() < CHECK_EVERY_MS) return;
	void findNewStartups().catch((e: unknown) =>
		console.error('[discover]', e instanceof Error ? e.message : e)
	);
}
