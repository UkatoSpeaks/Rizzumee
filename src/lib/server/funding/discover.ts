// Finds funded startups: feeds -> headline filter -> saved queue -> AI, one article at a time -> quote checks -> merge.
import { load } from 'cheerio';
import { AiError, type AiResult } from '#lib/server/ai/ask.js';
import type { ArticleForAi } from '#lib/server/ai/prompts/funding.js';
import type { FundingExtraction } from '#lib/server/ai/schemas.js';
import type { ScoreReasonRow } from '#lib/server/db/schema.js';
import { calculateScore } from '#lib/server/pipeline/score.js';
import { htmlToText } from '#lib/server/research/extract.js';
import { normalizeForMatch } from '#lib/server/research/facts.js';
import { isFounderRole } from '#lib/server/research/run.js';
import { FEEDS, looksLikeFunding, parseFeed, type FeedItem } from './feeds';
import { companyLinkedin, nameKey, personLinkedin, pickWebsite } from './match';

const DAY = 86_400_000;
export const MAX_AGE_DAYS = 60;
const EARLY = new Set(['Pre-seed', 'Seed', 'Pre-Series A', 'Series A']);
/** Below this the feed only had a summary, so the article page is read for the full text. */
const SHORT_TEXT = 600;
/** What is sent to the AI per article: the paragraphs about the round, not the whole page. */
const MAX_RELEVANT_CHARS = 2_500;
/** An article that fails this many times is set aside, so one bad page never blocks the queue. */
export const MAX_TRIES = 3;
/** After a failure that is not a daily limit, the queue waits this long and tries again. */
export const RETRY_AFTER_MS = 120_000;

export interface Deal {
	name: string;
	nameKey: string;
	domain: string | null;
	linkedinUrl: string | null;
	round: string;
	amountUsd: number | null;
	amountText: string | null;
	fundedAt: Date;
	sourceUrl: string;
	/** What it does, from a sentence in the article. Empty when the article did not say. */
	description: string;
	score: number;
	scoreReasons: ScoreReasonRow[];
	founders: { name: string; role: string; linkedinUrl: string | null; isFounder: true }[];
}

export interface QueuedArticle {
	url: string;
	feed: string;
	title: string;
	html: string;
	publishedAt: Date | null;
}

export interface FeedDeps {
	getFeed(url: string): Promise<string>;
	/** Saves new articles to the queue; returns how many were new. Known URLs are left alone. */
	enqueue(items: FeedItem[]): Promise<number>;
	now(): Date;
}

export interface FeedSummary {
	feeds: { name: string; ok: boolean; items: number; error?: string }[];
	/** Funding headlines from the last 60 days. */
	headlines: number;
	/** Of those, new to us and now waiting in the queue. */
	queued: number;
}

export interface QueueDeps {
	getArticle(url: string): Promise<string>;
	extract(articles: ArticleForAi[]): Promise<AiResult<FundingExtraction>>;
	/** Newest first; null when the queue is empty. */
	next(): Promise<QueuedArticle | null>;
	done(url: string, outcome: 'funding' | 'skipped'): Promise<void>;
	/** Counts a failed try; the article is set aside after MAX_TRIES. */
	failed(url: string, error: string): Promise<void>;
	/** Saves at once, so the startup shows in the list while the queue goes on. */
	saveDeal(deal: Deal): Promise<{ id: number; result: 'added' | 'merged' }>;
	afterDeal?(id: number, deal: Deal): Promise<void>;
	sleep(ms: number): Promise<void>;
	onWait(reason: string | null): void;
	now(): Date;
}

export interface QueueSummary {
	checked: number;
	added: number;
	merged: number;
	/** empty: all done; daily: every AI is out of free requests today; error: 3 failures in a row. */
	stopped: 'empty' | 'daily' | 'error';
	error: string | null;
}

const ROUND_WORDS: Record<string, RegExp> = {
	'Pre-seed': /\bpre-?seed\b/i,
	Seed: /\bseed\b/i,
	'Pre-Series A': /\bpre-?series a\b/i,
	'Series A': /\bseries a\b/i
};

/** True when `quote` is really in the article and, if given, mentions `must`. */
export function supported(quote: string | null, text: string, must?: string): boolean {
	if (!quote || normalizeForMatch(quote).split(' ').length < 4) return false;
	if (!normalizeForMatch(text).includes(normalizeForMatch(quote))) return false;
	return must === undefined || normalizeForMatch(quote).includes(normalizeForMatch(must));
}

/** The article body only, so the news site's menus and footers do not add links or text. */
function articleBody(html: string): string {
	const $ = load(html);
	return $('article').first().html() ?? $('main').first().html() ?? $('body').html() ?? html;
}

interface Candidate {
	item: FeedItem;
	text: string;
	links: string[];
}

/** Checks one AI deal against its article. Returns null when it is not an early round we can stand behind. */
export function checkDeal(
	d: FundingExtraction['deals'][number],
	c: Candidate,
	now: Date
): Deal | null {
	if (!supported(d.companyQuote, c.text, d.company)) return null;
	if (!d.round || !EARLY.has(d.round)) return null;
	if (!supported(d.roundQuote, c.text) || !ROUND_WORDS[d.round].test(d.roundQuote ?? ''))
		return null;
	// "Series A" also matches "pre-Series A", and "seed" matches "pre-seed": the quote decides.
	const q = d.roundQuote ?? '';
	const round =
		d.round === 'Series A' && ROUND_WORDS['Pre-Series A'].test(q)
			? 'Pre-Series A'
			: d.round === 'Seed' && ROUND_WORDS['Pre-seed'].test(q) && !/\bseed round\b/i.test(q)
				? 'Pre-seed'
				: d.round;
	const fundedAt = c.item.publishedAt;
	if (!fundedAt || now.getTime() - fundedAt.getTime() > MAX_AGE_DAYS * DAY) return null;
	const digits = d.amountText?.match(/\d[\d.,]*/)?.[0];
	const amountOk = Boolean(digits && d.amountQuote && supported(d.amountQuote, c.text, digits));
	const newsHost = new URL(c.item.link).hostname.replace(/^www\./, '');
	const { score, reasons } = calculateScore(
		{
			isAiProduct: null,
			isB2bSaas: null,
			teamSize: null,
			hiring: null,
			remote: null,
			round,
			fundedAt
		},
		now
	);
	return {
		name: d.company,
		nameKey: nameKey(d.company),
		domain: pickWebsite(d.company, c.links, newsHost),
		linkedinUrl: companyLinkedin(d.company, c.links),
		round,
		amountUsd: amountOk && d.amountUsd ? Math.round(d.amountUsd) : null,
		amountText: amountOk ? d.amountText : null,
		fundedAt,
		sourceUrl: c.item.link,
		description: d.whatItDoes && supported(d.whatItDoesQuote ?? null, c.text) ? d.whatItDoes : '',
		score,
		scoreReasons: reasons,
		founders: d.founders
			.filter((f) => supported(f.quote, c.text, f.name) && isFounderRole(f.role.trim() || f.quote))
			.map((f) => ({
				name: f.name,
				role: f.role || 'Co-founder',
				linkedinUrl: personLinkedin(f.name, c.links),
				isFounder: true as const
			}))
	};
}

const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Reads the feeds and queues new funding headlines. No AI here, so it is quick. */
export async function checkFeeds(deps: FeedDeps): Promise<FeedSummary> {
	const now = deps.now();
	const summary: FeedSummary = { feeds: [], headlines: 0, queued: 0 };
	const items: FeedItem[] = [];
	for (const feed of FEEDS) {
		try {
			const got = parseFeed(await deps.getFeed(feed.url), feed.name);
			if (got.length === 0) throw new Error('The feed had no items.');
			items.push(...got);
			summary.feeds.push({ name: feed.name, ok: true, items: got.length });
		} catch (e) {
			summary.feeds.push({ name: feed.name, ok: false, items: 0, error: why(e) });
		}
	}
	const fresh = items.filter(
		(i, at) =>
			looksLikeFunding(i.title) &&
			i.publishedAt !== null &&
			now.getTime() - i.publishedAt.getTime() <= MAX_AGE_DAYS * DAY &&
			items.findIndex((j) => j.link === i.link) === at
	);
	summary.headlines = fresh.length;
	summary.queued = fresh.length ? await deps.enqueue(fresh) : 0;
	return summary;
}

const FUNDING_LINE =
	/rais|fund|seed|series|round|invest|led by|backed|founder|ceo|crore|\bcr\b|million|\$|₹|\brs\.?\b|inr|usd|startup|platform|helps|builds|offers|provid|develop|enabl/i;

/**
 * The paragraphs that can hold the company, round, amount, founders and what it does: the
 * opening lines plus any line with a funding word. Quotes are checked against this same text.
 */
export function relevantText(title: string, text: string): string {
	const lines = text
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean);
	const keep = lines.filter((l, i) => i < 2 || FUNDING_LINE.test(l));
	let out = title;
	for (const line of keep) {
		if (out.length + line.length + 1 > MAX_RELEVANT_CHARS) break;
		out += `\n${line}`;
	}
	return out;
}

/** One article through the AI and the checks. Returns the saved deal, if any. */
async function processArticle(a: QueuedArticle, deps: QueueDeps) {
	let html = a.html;
	if (htmlToText(html, a.url).text.length < SHORT_TEXT) {
		try {
			html = articleBody(await deps.getArticle(a.url));
		} catch {
			// Keep the feed's summary; a round named in it can still be checked.
		}
	}
	const { text, links } = htmlToText(html, a.url);
	const c: Candidate = {
		item: { feed: a.feed, title: a.title, link: a.url, html, publishedAt: a.publishedAt },
		text: relevantText(a.title, text),
		links
	};
	const result = await deps.extract([{ n: 0, title: a.title, text: c.text }]);
	for (const d of result.data.deals) {
		if (d.article !== 0) continue;
		const deal = checkDeal(d, c, deps.now());
		if (deal) return deal;
	}
	return null;
}

/**
 * Works through the queue one article at a time, newest first, saving each startup as it is
 * found. Stops when the queue is empty, when every AI is out of free requests for today, or
 * after 3 failures in a row (the articles stay queued for next time).
 */
export async function drainQueue(deps: QueueDeps): Promise<QueueSummary> {
	const summary: QueueSummary = { checked: 0, added: 0, merged: 0, stopped: 'empty', error: null };
	let failures = 0;
	for (let a = await deps.next(); a; a = await deps.next()) {
		let deal: Deal | null;
		try {
			deal = await processArticle(a, deps);
		} catch (e) {
			if (e instanceof AiError && e.dailyLimit) {
				summary.stopped = 'daily';
				summary.error = e.message;
				break;
			}
			await deps.failed(a.url, why(e));
			if (++failures >= MAX_TRIES) {
				summary.stopped = 'error';
				summary.error = why(e);
				break;
			}
			deps.onWait(`The AI could not read an article. Trying again in 2 minutes. (${why(e)})`);
			await deps.sleep(RETRY_AFTER_MS);
			continue;
		}
		failures = 0;
		deps.onWait(null);
		if (deal) {
			const saved = await deps.saveDeal(deal);
			summary[saved.result]++;
			await deps.afterDeal?.(saved.id, deal);
		}
		await deps.done(a.url, deal ? 'funding' : 'skipped');
		summary.checked++;
	}
	deps.onWait(null);
	return summary;
}
