// The funding feeds, read as RSS with Cheerio's XML mode, and the headline filter that runs before any AI.
import { load } from 'cheerio';

/** Official feeds, checked working on 2026-12-23. A feed that fails is skipped and reported. */
export const FEEDS = [
	{ name: 'Inc42', url: 'https://inc42.com/feed/' },
	{ name: 'YourStory', url: 'https://yourstory.com/feed' },
	{ name: 'Entrackr', url: 'https://entrackr.com/rss' },
	{ name: 'TechCrunch', url: 'https://techcrunch.com/feed/' }
] as const;

export interface FeedItem {
	feed: string;
	title: string;
	link: string;
	publishedAt: Date | null;
	/** Article HTML from the feed (content:encoded or description); may be only a summary. */
	html: string;
}

export function parseFeed(xml: string, feed: string): FeedItem[] {
	const $ = load(xml, { xml: true });
	const items: FeedItem[] = [];
	$('item, entry').each((_, el) => {
		const node = $(el);
		const title = node.children('title').first().text().trim();
		const link =
			node.children('link').first().text().trim() ||
			node.children('link').first().attr('href')?.trim() ||
			'';
		const date = node.children('pubDate, published, updated').first().text().trim();
		const html =
			node.children('content\\:encoded').first().text() ||
			node.children('content').first().text() ||
			node.children('description, summary').first().text();
		const publishedAt = date ? new Date(date) : null;
		if (title && /^https?:\/\//.test(link))
			items.push({
				feed,
				title,
				link,
				publishedAt: publishedAt && !Number.isNaN(publishedAt.getTime()) ? publishedAt : null,
				html
			});
	});
	return items;
}

const FUNDING =
	/\b(raises?|raised|raising|secures?|secured|bags?|bagged|nets?|lands?|closes?|gets?|picks up|funding|seed|pre-seed|series a|pre-series a|backed)\b/i;
// Later rounds, public markets and news that is not a new round.
const NOT_EARLY =
	/\b(series [b-h]|ipo|listing|shares|stock|acquires?|acquired|acquisition|merger|layoffs?|lays off|revenue|losses?|profit|fy\d\d|valuation cut|shuts? down|debt|fund launch|launches .* fund|\w+ fund (i|ii|iii|iv|v)\b)/i;

/** True for headlines that may announce an early round. Cheap, so the AI only sees likely ones. */
export function looksLikeFunding(title: string): boolean {
	return FUNDING.test(title) && !NOT_EARLY.test(title);
}
