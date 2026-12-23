// Wires discovery to the real feeds, AI and database, and keeps research within 8 startups a day.
// The article queue lives in feed_items, so a reload or restart picks up where it stopped.
import {
	and,
	asc,
	count,
	desc,
	eq,
	gte,
	ilike,
	isNotNull,
	isNull,
	lt,
	ne,
	or,
	sql
} from 'drizzle-orm';
import { extractFunding } from '#lib/server/ai/index.js';
import { config } from '#lib/server/config.js';
import { db } from '#lib/server/db/index.js';
import { contacts, feedItems, startups } from '#lib/server/db/schema.js';
import { addPeople, getSettingsRow, saveSettings } from '#lib/server/db/queries.js';
import { kolkataDayStart } from '#lib/server/mail/limit.js';
import { calculateScore } from '#lib/server/pipeline/score.js';
import { createFetcher } from '#lib/server/research/fetch.js';
import { researchExisting } from '#lib/server/research/index.js';
import {
	checkFeeds,
	drainQueue,
	MAX_TRIES,
	type Deal,
	type FeedSummary,
	type QueueSummary
} from './discover';
import type { FeedItem } from './feeds';
import { findWebsite } from './website';

export const MAX_RESEARCH_PER_DAY = 8;
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

async function saveDeal(d: Deal): Promise<{ id: number; result: 'added' | 'merged' }> {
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
					description: old.description || d.description,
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
		return { id, result: old ? 'merged' : 'added' };
	});
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function enqueue(items: FeedItem[]): Promise<number> {
	const rows = await db
		.insert(feedItems)
		.values(
			items.map((i) => ({
				url: i.link,
				feed: i.feed,
				title: i.title,
				body: i.html,
				publishedAt: i.publishedAt,
				outcome: 'queued' as const
			}))
		)
		.onConflictDoNothing()
		.returning({ url: feedItems.url });
	return rows.length;
}

/** Website finding for one startup without a domain. Never throws: a failure is logged and saved. */
async function findWebsiteFor(id: number): Promise<void> {
	try {
		const [s] = await db.select().from(startups).where(eq(startups.id, id));
		if (!s || s.domain) return;
		const founders = await db
			.select({ name: contacts.name })
			.from(contacts)
			.where(and(eq(contacts.startupId, id), eq(contacts.isFounder, true)));
		const fetcher = createFetcher();
		const result = await findWebsite(
			{
				name: s.name,
				founders: founders.map((f) => f.name),
				description: s.description,
				rejected: s.websiteRejected
			},
			{
				async otherArticles(name) {
					const rows = await db
						.select({ url: feedItems.url, html: feedItems.body })
						.from(feedItems)
						.where(
							and(
								ilike(feedItems.body, `%${name.replace(/[%_\\]/g, '\\$&')}%`),
								s.sourceUrl ? ne(feedItems.url, s.sourceUrl) : undefined
							)
						)
						.limit(10);
					return rows;
				},
				getPage: (url) => fetcher.getPage(url),
				async taken(domain) {
					const rows = await db
						.select({ id: startups.id })
						.from(startups)
						.where(and(eq(startups.domain, domain), ne(startups.id, id)));
					return rows.length > 0;
				}
			}
		);
		await db
			.update(startups)
			.set({
				websiteCheckedAt: new Date(),
				...(result.kind === 'found' ? { domain: result.domain, websiteGuess: null } : {}),
				...(result.kind === 'guess'
					? { websiteGuess: { domain: result.domain, title: result.title, url: result.url } }
					: {})
			})
			.where(and(eq(startups.id, id), isNull(startups.domain)));
		if (result.kind === 'found') {
			console.info(`[website] ${s.name}: ${result.domain} (from the ${result.how})`);
			kickResearch();
		}
	} catch (e) {
		console.error(`[website] startup ${id}:`, e instanceof Error ? e.message : e);
		await db
			.update(startups)
			.set({ websiteCheckedAt: new Date() })
			.where(eq(startups.id, id))
			.catch(() => undefined);
	}
}

function queueDeps() {
	const fetcher = createFetcher();
	return {
		getArticle: async (url: string) => (await fetcher.getPage(url)).html,
		extract: (articles: Parameters<typeof extractFunding>[0]) =>
			extractFunding(articles, { sleep, onWait: (r: string) => (state.waiting = r) }),
		async next() {
			const [row] = await db
				.select()
				.from(feedItems)
				.where(and(eq(feedItems.outcome, 'queued'), lt(feedItems.tries, MAX_TRIES)))
				.orderBy(sql`${feedItems.publishedAt} desc nulls last`, asc(feedItems.url))
				.limit(1);
			return row
				? {
						url: row.url,
						feed: row.feed,
						title: row.title,
						html: row.body,
						publishedAt: row.publishedAt
					}
				: null;
		},
		async done(url: string, outcome: 'funding' | 'skipped') {
			await db
				.update(feedItems)
				.set({ outcome, processedAt: new Date(), error: null })
				.where(eq(feedItems.url, url));
		},
		async failed(url: string, error: string) {
			await db
				.update(feedItems)
				.set({
					tries: sql`${feedItems.tries} + 1`,
					error,
					outcome: sql`case when ${feedItems.tries} + 1 >= ${MAX_TRIES} then 'failed' else 'queued' end`,
					processedAt: sql`case when ${feedItems.tries} + 1 >= ${MAX_TRIES} then now() else null end`
				})
				.where(eq(feedItems.url, url));
		},
		saveDeal,
		async afterDeal(id: number, deal: Deal) {
			if (!deal.domain) await findWebsiteFor(id);
			else kickResearch();
		},
		sleep,
		onWait: (r: string | null) => (state.waiting = r),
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
			// Background: wait out busy or per-minute-limited AI instead of failing.
			await researchExisting(id, { sleep, onWait: (r) => (state.waiting = r) });
		} catch (e) {
			console.error(`[research] startup ${id}:`, e instanceof Error ? e.message : e);
		}
	}
	return next.length;
}

export interface DiscoveryState {
	/** Reading the feeds (a few seconds). */
	checking: boolean;
	/** The AI is working through the article queue. */
	working: boolean;
	researching: boolean;
	/** Articles checked since the last feed check, and how many that makes with those still queued. */
	checked: number;
	total: number;
	/** Why the queue is waiting right now ("Gemini is busy..."), if it is. */
	waiting: string | null;
	/** Why the queue stopped early: a daily limit or repeated failures. */
	stopped: string | null;
	lastCheckedAt: string | null;
	last: FeedSummary | null;
	error: string | null;
}

// One feed check and one queue worker at a time for the whole server.
const state = {
	checking: false,
	working: false,
	researching: false,
	researchAgain: false,
	waiting: null as string | null,
	stopped: null as string | null,
	last: null as FeedSummary | null,
	lastQueue: null as QueueSummary | null,
	error: null as string | null
};

async function queueCounts(since: Date | null): Promise<{ checked: number; queued: number }> {
	const [row] = await db
		.select({
			queued: sql<number>`count(*) filter (where ${feedItems.outcome} = 'queued' and ${feedItems.tries} < ${MAX_TRIES})`,
			checked: since
				? sql<number>`count(*) filter (where ${feedItems.processedAt} >= ${since.toISOString()})`
				: sql<number>`0`
		})
		.from(feedItems);
	return { checked: Number(row?.checked ?? 0), queued: Number(row?.queued ?? 0) };
}

export async function discoveryState(): Promise<DiscoveryState> {
	const s = await getSettingsRow();
	const { checked, queued } = await queueCounts(s.lastFeedCheckAt);
	return {
		checking: state.checking,
		working: state.working,
		researching: state.researching,
		checked,
		total: checked + queued,
		waiting: state.waiting,
		stopped: state.stopped,
		lastCheckedAt: s.lastFeedCheckAt?.toISOString() ?? null,
		last: state.last,
		error: state.error
	};
}

/** Research in the background; a website found mid-run gets another pass when it ends. */
function kickResearch() {
	if (state.researching) {
		state.researchAgain = true;
		return;
	}
	state.researching = true;
	state.researchAgain = false;
	void researchQueue()
		.catch((e: unknown) => (state.error = e instanceof Error ? e.message : String(e)))
		.finally(() => {
			state.researching = false;
			if (state.researchAgain) kickResearch();
		});
}

/** Startups saved before website finding existed, or whose check never ran. */
async function checkMissingWebsites() {
	const rows = await db
		.select({ id: startups.id })
		.from(startups)
		.where(
			and(
				isNull(startups.domain),
				isNull(startups.websiteCheckedAt),
				eq(startups.isSample, false),
				or(eq(startups.status, 'new'), eq(startups.status, 'kept'))
			)
		);
	for (const { id } of rows) await findWebsiteFor(id);
}

/** Starts the queue worker unless it is already running. Returns at once. */
export function startQueue(): void {
	if (state.working) return;
	state.working = true;
	state.stopped = null;
	void drainQueue(queueDeps())
		.then(async (q) => {
			state.lastQueue = q;
			if (q.stopped === 'daily')
				state.stopped = `The free AI requests for today are used up. The rest continues tomorrow. (${q.error})`;
			else if (q.stopped === 'error')
				state.stopped = `Stopped after 3 failures in a row. Press Find new startups to try again. (${q.error})`;
			await checkMissingWebsites();
		})
		.catch((e: unknown) => {
			state.error = e instanceof Error ? e.message : String(e);
			console.error('[queue]', state.error);
		})
		.finally(() => {
			state.working = false;
			state.waiting = null;
			kickResearch();
		});
}

/** Checks the feeds now and queues new articles; the AI works through them in the background. */
export async function findNewStartups(): Promise<FeedSummary> {
	if (state.checking) throw new Error('Already checking the feeds.');
	state.checking = true;
	state.error = null;
	try {
		const summary = await checkFeeds({
			getFeed: async (url) => (await createFetcher().getPage(url, 'feed')).html,
			enqueue,
			now: () => new Date()
		});
		await saveSettings({ lastFeedCheckAt: new Date() });
		state.last = summary;
		startQueue();
		return summary;
	} catch (e) {
		state.error = e instanceof Error ? e.message : String(e);
		throw e;
	} finally {
		state.checking = false;
	}
}

/**
 * On app open: checks the feeds if the last check was over 6 hours ago, otherwise carries on
 * with any articles still queued (after a reload or restart). Never blocks the page.
 */
export async function maybeFindNewStartups(): Promise<void> {
	if (!config.autoDiscover || state.checking) return;
	const last = (await getSettingsRow()).lastFeedCheckAt;
	if (!last || Date.now() - last.getTime() >= CHECK_EVERY_MS) {
		void findNewStartups().catch((e: unknown) =>
			console.error('[discover]', e instanceof Error ? e.message : e)
		);
		return;
	}
	// A daily stop is not retried on every page load; the next feed check or tomorrow resumes it.
	if (state.working || state.stopped) return;
	const { queued } = await queueCounts(null);
	if (queued > 0) startQueue();
}
