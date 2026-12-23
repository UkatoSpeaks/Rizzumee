// Finds funded startups: feeds -> headline filter -> AI extraction -> quote checks -> merge by name.
import { load } from 'cheerio';
import type { AiResult } from '#lib/server/ai/ask.js';
import type { ArticleForAi } from '#lib/server/ai/prompts/funding.js';
import type { FundingExtraction } from '#lib/server/ai/schemas.js';
import type { ScoreReasonRow } from '#lib/server/db/schema.js';
import { calculateScore } from '#lib/server/pipeline/score.js';
import { htmlToText } from '#lib/server/research/extract.js';
import { normalizeForMatch } from '#lib/server/research/facts.js';
import { FEEDS, looksLikeFunding, parseFeed, type FeedItem } from './feeds';
import { companyLinkedin, nameKey, personLinkedin, pickWebsite } from './match';

const DAY = 86_400_000;
export const MAX_AGE_DAYS = 60;
const EARLY = new Set(['Pre-seed', 'Seed', 'Pre-Series A', 'Series A']);
const BATCH = 5;
/** Below this the feed only had a summary, so the article page is read for the full text. */
const SHORT_TEXT = 600;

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
	score: number;
	scoreReasons: ScoreReasonRow[];
	founders: { name: string; role: string; linkedinUrl: string | null; isFounder: true }[];
}

export interface DiscoverDeps {
	getFeed(url: string): Promise<string>;
	getArticle(url: string): Promise<string>;
	extract(articles: ArticleForAi[]): Promise<AiResult<FundingExtraction>>;
	seen(urls: string[]): Promise<Set<string>>;
	markSeen(rows: { url: string; feed: string; outcome: 'funding' | 'skipped' }[]): Promise<void>;
	saveDeal(deal: Deal): Promise<'added' | 'merged'>;
	now(): Date;
}

export interface DiscoverSummary {
	feeds: { name: string; ok: boolean; items: number; error?: string }[];
	/** Headlines that looked like funding news and were new to us. */
	candidates: number;
	added: number;
	merged: number;
	/** Set when the AI could not be used; those articles are tried again next time. */
	aiError: string | null;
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
		score,
		scoreReasons: reasons,
		founders: d.founders
			.filter((f) => supported(f.quote, c.text, f.name) && /founder/i.test(`${f.role} ${f.quote}`))
			.map((f) => ({
				name: f.name,
				role: f.role || 'Co-founder',
				linkedinUrl: personLinkedin(f.name, c.links),
				isFounder: true as const
			}))
	};
}

const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function discover(deps: DiscoverDeps): Promise<DiscoverSummary> {
	const now = deps.now();
	const summary: DiscoverSummary = { feeds: [], candidates: 0, added: 0, merged: 0, aiError: null };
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
		(i) =>
			looksLikeFunding(i.title) &&
			i.publishedAt !== null &&
			now.getTime() - i.publishedAt.getTime() <= MAX_AGE_DAYS * DAY
	);
	const already = await deps.seen(fresh.map((i) => i.link));
	const todo = fresh.filter(
		(i, at) => !already.has(i.link) && fresh.findIndex((j) => j.link === i.link) === at
	);
	summary.candidates = todo.length;

	for (let start = 0; start < todo.length; start += BATCH) {
		const batch: Candidate[] = [];
		for (const item of todo.slice(start, start + BATCH)) {
			let html = item.html;
			if (htmlToText(html, item.link).text.length < SHORT_TEXT) {
				try {
					html = articleBody(await deps.getArticle(item.link));
				} catch {
					// Keep the feed's summary; a round named in it can still be checked.
				}
			}
			const { text, links } = htmlToText(html, item.link);
			batch.push({ item, text: `${item.title}\n${text}`, links });
		}
		let result: AiResult<FundingExtraction>;
		try {
			result = await deps.extract(batch.map((c, n) => ({ n, title: c.item.title, text: c.text })));
		} catch (e) {
			summary.aiError = why(e);
			break;
		}
		const outcome = new Map<string, 'funding' | 'skipped'>();
		for (const d of result.data.deals) {
			const c = batch[d.article];
			if (!c || outcome.get(c.item.link) === 'funding') continue;
			const deal = checkDeal(d, c, now);
			if (!deal) continue;
			outcome.set(c.item.link, 'funding');
			summary[(await deps.saveDeal(deal)) === 'added' ? 'added' : 'merged']++;
		}
		await deps.markSeen(
			batch.map((c) => ({
				url: c.item.link,
				feed: c.item.feed,
				outcome: outcome.get(c.item.link) ?? 'skipped'
			}))
		);
	}
	return summary;
}
