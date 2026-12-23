import { describe, expect, it } from 'vitest';
import { AiError } from '#lib/server/ai/ask.js';
import type { FundingExtraction } from '#lib/server/ai/schemas.js';
import {
	checkFeeds,
	drainQueue,
	MAX_TRIES,
	relevantText,
	type Deal,
	type FeedDeps,
	type QueuedArticle,
	type QueueDeps
} from './discover';
import { looksLikeFunding, parseFeed } from './feeds';
import { companyLinkedin, linkedinSearch, nameKey, personLinkedin, pickWebsite } from './match';

const NOW = new Date('2026-12-23T10:00:00Z');

const rss = (items: string) =>
	`<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>x</title>${items}</channel></rss>`;

const ARTICLE = `<p>Bengaluru-based Acme Labs has raised $2 million in a seed round led by Big Capital.</p>
<p>Acme Labs was founded by Asha Rao and Vikram Shah in 2024 to read invoices with AI.</p>
<p>The money will go to hiring engineers. Visit <a href="https://www.acmelabs.ai/">Acme</a> or
<a href="https://www.linkedin.com/company/acme-labs/">LinkedIn</a>, <a href="https://www.linkedin.com/in/asha-rao-12/">Asha</a>.
${'More words about the round and the market. '.repeat(20)}</p>`;

const item = (
	title: string,
	link: string,
	date = 'Tue, 22 Dec 2026 08:00:00 +0000',
	html = ARTICLE
) =>
	`<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate><content:encoded><![CDATA[${html}]]></content:encoded></item>`;

describe('feeds', () => {
	it('parses RSS items with title, link, date and article HTML', () => {
		const [i] = parseFeed(
			rss(item('Acme Labs raises $2M seed', 'https://inc42.com/buzz/acme')),
			'Inc42'
		);
		expect(i).toMatchObject({
			feed: 'Inc42',
			title: 'Acme Labs raises $2M seed',
			link: 'https://inc42.com/buzz/acme'
		});
		expect(i.publishedAt?.toISOString()).toBe('2026-12-22T08:00:00.000Z');
		expect(i.html).toContain('seed round');
	});

	it('keeps funding headlines and drops later rounds, IPOs and results in code', () => {
		expect(looksLikeFunding('Acme Labs raises $2M in seed round')).toBe(true);
		expect(looksLikeFunding('Exclusive: Zouk raises Rs 75 Cr from Tata Capital')).toBe(true);
		expect(looksLikeFunding('Beta bags Series B funding')).toBe(false);
		expect(looksLikeFunding('Travelstack shares fall after IPO')).toBe(false);
		expect(looksLikeFunding('Stable Money reports FY26 revenue')).toBe(false);
		expect(looksLikeFunding('MeitY summons Meta officials')).toBe(false);
	});
});

describe('website from the article', () => {
	const links = [
		'https://inc42.com/tag/ai',
		'https://www.linkedin.com/company/acme-labs/',
		'https://twitter.com/acme',
		'https://www.acmelabs.ai/'
	];

	it('takes the one link whose domain matches the company', () => {
		expect(pickWebsite('Acme Labs', links, 'inc42.com')).toBe('acmelabs.ai');
		expect(pickWebsite('Acme', ['https://getacme.com/pricing'], 'inc42.com')).toBe('getacme.com');
	});

	it('refuses a wrong website: an investor, the news site or social links', () => {
		expect(
			pickWebsite('Acme Labs', ['https://bigcapital.vc', 'https://inc42.com/x'], 'inc42.com')
		).toBeNull();
		expect(pickWebsite('Acme', ['https://www.linkedin.com/company/acme'], 'inc42.com')).toBeNull();
		expect(pickWebsite('Zouk', ['https://tatacapital.com'], 'entrackr.com')).toBeNull();
		// A name inside a longer unrelated word is not a match.
		expect(pickWebsite('Ola', ['https://granola.so'], 'techcrunch.com')).toBeNull();
	});

	it('is unsure when two different domains match, and shows "Add website" instead', () => {
		expect(pickWebsite('Acme', ['https://acme.ai', 'https://acme.com'], 'inc42.com')).toBeNull();
	});

	it('takes LinkedIn links only when the slug matches, and builds a search otherwise', () => {
		expect(companyLinkedin('Acme Labs', links)).toBe('https://www.linkedin.com/company/acme-labs');
		expect(companyLinkedin('Other', links)).toBeNull();
		expect(personLinkedin('Asha Rao', ['https://in.linkedin.com/in/asha-rao-12'])).toBe(
			'https://www.linkedin.com/in/asha-rao-12'
		);
		expect(personLinkedin('Vikram Shah', ['https://www.linkedin.com/in/asha-rao-12'])).toBeNull();
		expect(linkedinSearch('Asha Rao', 'Acme & Co')).toBe(
			'https://www.linkedin.com/search/results/people/?keywords=Asha%20Rao%20Acme%20%26%20Co'
		);
	});

	it('gives the same key to the same company written differently', () => {
		expect(nameKey('Acme Labs Pvt Ltd')).toBe(nameKey('acme'));
		expect(nameKey('Acme AI')).toBe('acme');
		expect(nameKey('Zouk')).not.toBe(nameKey('Zoukk'));
	});
});

const deal = (
	over: Partial<FundingExtraction['deals'][number]> = {}
): FundingExtraction['deals'][number] => ({
	article: 0,
	company: 'Acme Labs',
	companyQuote:
		'Bengaluru-based Acme Labs has raised $2 million in a seed round led by Big Capital.',
	round: 'Seed',
	roundQuote: 'Bengaluru-based Acme Labs has raised $2 million in a seed round led by Big Capital.',
	amountText: '$2 million',
	amountUsd: 2_000_000,
	amountQuote:
		'Bengaluru-based Acme Labs has raised $2 million in a seed round led by Big Capital.',
	founders: [
		{
			name: 'Asha Rao',
			role: 'Co-founder',
			quote: 'Acme Labs was founded by Asha Rao and Vikram Shah in 2024 to read invoices with AI.'
		}
	],
	...over
});

/** An in-memory queue with the same rules as feed_items: one row per URL, newest first. */
function setup(feeds: Record<string, string>, answers: FundingExtraction['deals'][]) {
	const saved: Deal[] = [];
	const byKey = new Map<string, Deal>();
	const rows = new Map<string, QueuedArticle & { outcome: string; tries: number }>();
	const order: string[] = [];
	const waits: (string | null)[] = [];
	let aiCalls = 0;
	const feed: FeedDeps = {
		getFeed: async (url) => {
			if (feeds[url]) return feeds[url];
			throw new Error('The site answered 403.');
		},
		enqueue: async (items) => {
			let n = 0;
			for (const i of items) {
				if (rows.has(i.link)) continue;
				rows.set(i.link, {
					url: i.link,
					feed: i.feed,
					title: i.title,
					html: i.html,
					publishedAt: i.publishedAt,
					outcome: 'queued',
					tries: 0
				});
				n++;
			}
			return n;
		},
		now: () => NOW
	};
	const queue: QueueDeps = {
		getArticle: async () => '<html><body><article><p>short</p></article></body></html>',
		extract: async () => {
			aiCalls++;
			return {
				data: { deals: answers.shift() ?? [] },
				model: 'fake',
				cached: false,
				requests: 1,
				fallback: null
			};
		},
		next: async () => {
			const left = [...rows.values()]
				.filter((r) => r.outcome === 'queued' && r.tries < MAX_TRIES)
				.sort((x, y) => (y.publishedAt?.getTime() ?? 0) - (x.publishedAt?.getTime() ?? 0));
			if (left[0]) order.push(left[0].url);
			return left[0] ?? null;
		},
		done: async (url, outcome) => {
			const r = rows.get(url);
			if (r) r.outcome = outcome;
		},
		failed: async (url) => {
			const r = rows.get(url);
			if (r && ++r.tries >= MAX_TRIES) r.outcome = 'failed';
		},
		// Same rule as the database: one row per name key.
		saveDeal: async (x) => {
			saved.push(x);
			if (byKey.has(x.nameKey)) return { id: 1, result: 'merged' };
			byKey.set(x.nameKey, x);
			return { id: byKey.size, result: 'added' };
		},
		sleep: async () => undefined,
		onWait: (r) => waits.push(r),
		now: () => NOW
	};
	const run = async () => ({ feeds: await checkFeeds(feed), queue: await drainQueue(queue) });
	return { feed, queue, run, saved, byKey, rows, order, waits, aiCalls: () => aiCalls };
}

describe('feed check and queue', () => {
	it('extracts a seed deal with website, LinkedIn and founders, and skips a feed that fails', async () => {
		const { run, saved } = setup(
			{
				'https://inc42.com/feed/': rss(
					item('Acme Labs raises $2M seed round', 'https://inc42.com/buzz/acme')
				)
			},
			[
				[
					deal({
						whatItDoes: 'AI that reads invoices',
						whatItDoesQuote:
							'Acme Labs was founded by Asha Rao and Vikram Shah in 2024 to read invoices with AI.'
					})
				]
			]
		);
		const s = await run();
		expect(s.feeds.feeds.find((f) => f.name === 'YourStory')).toMatchObject({
			ok: false,
			error: 'The site answered 403.'
		});
		expect(s.feeds).toMatchObject({ headlines: 1, queued: 1 });
		expect(s.queue).toMatchObject({ checked: 1, added: 1, merged: 0, stopped: 'empty' });
		expect(saved[0]).toMatchObject({
			name: 'Acme Labs',
			domain: 'acmelabs.ai',
			linkedinUrl: 'https://www.linkedin.com/company/acme-labs',
			round: 'Seed',
			amountUsd: 2_000_000,
			description: 'AI that reads invoices',
			founders: [{ name: 'Asha Rao', linkedinUrl: 'https://www.linkedin.com/in/asha-rao-12' }]
		});
	});

	it('drops a description without its sentence', async () => {
		const { run, saved } = setup(
			{ 'https://inc42.com/feed/': rss(item('Acme Labs raises $2M seed', 'https://inc42.com/a')) },
			[
				[
					deal({
						whatItDoes: 'Rockets',
						whatItDoesQuote: 'Acme Labs builds rockets for the moon and mars.'
					})
				]
			]
		);
		await run();
		expect(saved[0].description).toBe('');
	});

	it('merges the same startup reported by two feeds, one article at a time, newest first', async () => {
		const { run, byKey, order, aiCalls } = setup(
			{
				'https://inc42.com/feed/': rss(
					item(
						'Acme Labs raises $2M seed',
						'https://inc42.com/buzz/acme',
						'Mon, 21 Dec 2026 08:00:00 +0000'
					)
				),
				'https://entrackr.com/rss': rss(
					item(
						'Acme raises seed funding',
						'https://entrackr.com/acme',
						'Tue, 22 Dec 2026 08:00:00 +0000'
					)
				)
			},
			[[deal({ company: 'Acme' })], [deal()]]
		);
		const s = await run();
		expect(s.queue).toMatchObject({ added: 1, merged: 1 });
		expect(byKey.size).toBe(1);
		expect(aiCalls()).toBe(2);
		expect(order).toEqual(['https://entrackr.com/acme', 'https://inc42.com/buzz/acme']);
	});

	it('saves each startup as soon as it is found', async () => {
		const { run, queue, saved } = setup(
			{
				'https://inc42.com/feed/': rss(
					item(
						'Acme Labs raises $2M seed',
						'https://inc42.com/a',
						'Tue, 22 Dec 2026 08:00:00 +0000'
					) +
						item('Beta raises seed round', 'https://inc42.com/b', 'Mon, 21 Dec 2026 08:00:00 +0000')
				)
			},
			[[deal()], []]
		);
		const seenWhenSecondAsked: number[] = [];
		const extract = queue.extract.bind(queue);
		queue.extract = async (a) => {
			seenWhenSecondAsked.push(saved.length);
			return extract(a);
		};
		await run();
		expect(seenWhenSecondAsked).toEqual([0, 1]);
	});

	it('drops values without a supporting sentence, later rounds and old news', async () => {
		const { run, saved } = setup(
			{
				'https://inc42.com/feed/': rss(
					item(
						'Acme Labs raises $2M seed',
						'https://inc42.com/a',
						'Tue, 22 Dec 2026 08:00:00 +0000'
					) +
						item(
							'Beta raises seed round',
							'https://inc42.com/b',
							'Mon, 21 Dec 2026 08:00:00 +0000'
						) +
						item(
							'Gamma raises seed round',
							'https://inc42.com/c',
							'Mon, 01 Jun 2026 08:00:00 +0000'
						)
				)
			},
			[
				[deal({ amountQuote: 'Acme raised $20 million from everyone in a big round.' })],
				[
					deal({
						company: 'Beta',
						companyQuote: 'Beta raised $5M in a Series B round today.',
						round: 'Series B or later'
					})
				]
			]
		);
		const s = await run();
		// Gamma is older than 60 days, so it is never queued.
		expect(s.feeds.queued).toBe(2);
		expect(saved).toHaveLength(1);
		expect(saved[0]).toMatchObject({ amountUsd: null, amountText: null });
	});

	it('never asks the AI twice about the same article', async () => {
		const feeds = {
			'https://inc42.com/feed/': rss(item('Acme Labs raises $2M seed', 'https://inc42.com/a'))
		};
		const { run, aiCalls } = setup(feeds, [[deal()]]);
		await run();
		const again = await run();
		expect(again.feeds.queued).toBe(0);
		expect(aiCalls()).toBe(1);
	});

	it('keeps the queue after a failure, waits and tries again', async () => {
		const { run, queue, rows, waits } = setup(
			{ 'https://inc42.com/feed/': rss(item('Acme Labs raises $2M seed', 'https://inc42.com/a')) },
			[[deal()]]
		);
		const extract = queue.extract.bind(queue);
		let calls = 0;
		queue.extract = async (a) => {
			if (++calls === 1) throw new AiError('Gemini 503 and Groq 429.');
			return extract(a);
		};
		const s = await run();
		expect(s.queue).toMatchObject({ added: 1, stopped: 'empty' });
		expect(waits[0]).toMatch(/Trying again in 2 minutes/);
		expect(rows.get('https://inc42.com/a')?.outcome).toBe('funding');
	});

	it('stops at a daily limit and leaves the articles queued', async () => {
		const { run, queue, rows } = setup(
			{ 'https://inc42.com/feed/': rss(item('Acme Labs raises $2M seed', 'https://inc42.com/a')) },
			[]
		);
		queue.extract = async () => Promise.reject(new AiError('Out for today.', true));
		const s = await run();
		expect(s.queue).toMatchObject({ stopped: 'daily', checked: 0 });
		expect(rows.get('https://inc42.com/a')).toMatchObject({ outcome: 'queued', tries: 0 });
	});

	it('sets an article aside after 3 tries and stops after 3 failures in a row', async () => {
		const { run, queue, rows } = setup(
			{ 'https://inc42.com/feed/': rss(item('Acme Labs raises $2M seed', 'https://inc42.com/a')) },
			[]
		);
		queue.extract = async () => Promise.reject(new Error('No AI is connected.'));
		const s = await run();
		expect(s.queue).toMatchObject({ stopped: 'error', error: 'No AI is connected.' });
		expect(rows.get('https://inc42.com/a')).toMatchObject({ outcome: 'failed', tries: 3 });
	});
});

describe('relevantText', () => {
	it('sends the opening and the funding paragraphs only, within the limit', () => {
		const text = [
			'Acme Labs has raised $2 million in a seed round.',
			'It was a sunny day.',
			'The weather stayed fine.',
			'Asha Rao, co-founder, said the money goes to hiring.',
			'Cricket scores were high.'
		].join('\n');
		const out = relevantText('Acme raises', text);
		expect(out).toContain('Asha Rao, co-founder');
		expect(out).toContain('It was a sunny day.');
		expect(out).not.toContain('Cricket');
		expect(
			relevantText('t', `${'Raised a seed round. '.repeat(40)}\n`.repeat(20)).length
		).toBeLessThanOrEqual(2_500);
	});
});
