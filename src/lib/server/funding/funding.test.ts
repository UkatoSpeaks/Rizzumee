import { describe, expect, it } from 'vitest';
import type { FundingExtraction } from '#lib/server/ai/schemas.js';
import { discover, type Deal, type DiscoverDeps } from './discover';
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

function setup(feeds: Record<string, string>, answers: FundingExtraction['deals'][]) {
	const saved: Deal[] = [];
	const seen = new Set<string>();
	const byKey = new Map<string, Deal>();
	let aiCalls = 0;
	const d: DiscoverDeps = {
		getFeed: async (url) => {
			if (feeds[url]) return feeds[url];
			throw new Error('The site answered 403.');
		},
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
		seen: async (urls) => new Set(urls.filter((u) => seen.has(u))),
		markSeen: async (rows) => rows.forEach((r) => seen.add(r.url)),
		// Same rule as the database: one row per name key.
		saveDeal: async (x) => {
			saved.push(x);
			if (byKey.has(x.nameKey)) return 'merged';
			byKey.set(x.nameKey, x);
			return 'added';
		},
		now: () => NOW
	};
	return { d, saved, byKey, aiCalls: () => aiCalls };
}

describe('discover', () => {
	it('extracts a seed deal with website, LinkedIn and founders, and skips a feed that fails', async () => {
		const { d, saved } = setup(
			{
				'https://inc42.com/feed/': rss(
					item('Acme Labs raises $2M seed round', 'https://inc42.com/buzz/acme')
				)
			},
			[[deal()]]
		);
		const s = await discover(d);
		expect(s.feeds.find((f) => f.name === 'YourStory')).toMatchObject({
			ok: false,
			error: 'The site answered 403.'
		});
		expect(s).toMatchObject({ candidates: 1, added: 1, merged: 0, aiError: null });
		expect(saved[0]).toMatchObject({
			name: 'Acme Labs',
			domain: 'acmelabs.ai',
			linkedinUrl: 'https://www.linkedin.com/company/acme-labs',
			round: 'Seed',
			amountUsd: 2_000_000,
			founders: [{ name: 'Asha Rao', linkedinUrl: 'https://www.linkedin.com/in/asha-rao-12' }]
		});
	});

	it('merges the same startup reported by two feeds', async () => {
		const { d, byKey } = setup(
			{
				'https://inc42.com/feed/': rss(
					item('Acme Labs raises $2M seed', 'https://inc42.com/buzz/acme')
				),
				'https://entrackr.com/rss': rss(
					item('Acme raises seed funding', 'https://entrackr.com/acme')
				)
			},
			// Both articles go to the AI in one batch.
			[[deal(), deal({ article: 1, company: 'Acme' })]]
		);
		const s = await discover(d);
		expect(s).toMatchObject({ added: 1, merged: 1 });
		expect(byKey.size).toBe(1);
	});

	it('drops values without a supporting sentence, later rounds and old news', async () => {
		const { d, saved } = setup(
			{
				'https://inc42.com/feed/': rss(
					item('Acme Labs raises $2M seed', 'https://inc42.com/a') +
						item('Beta raises seed round', 'https://inc42.com/b') +
						item(
							'Gamma raises seed round',
							'https://inc42.com/c',
							'Mon, 01 Jun 2026 08:00:00 +0000'
						)
				)
			},
			[
				[
					deal({ amountQuote: 'Acme raised $20 million from everyone in a big round.' }),
					deal({
						article: 1,
						company: 'Beta',
						companyQuote: 'Beta raised $5M in a Series B round today.',
						round: 'Series B or later'
					})
				]
			]
		);
		const s = await discover(d);
		// Gamma is older than 60 days, so the AI never sees it.
		expect(s.candidates).toBe(2);
		expect(saved).toHaveLength(1);
		expect(saved[0]).toMatchObject({ amountUsd: null, amountText: null });
	});

	it('never asks the AI twice about the same article', async () => {
		const feeds = {
			'https://inc42.com/feed/': rss(item('Acme Labs raises $2M seed', 'https://inc42.com/a'))
		};
		const { d, aiCalls } = setup(feeds, [[deal()]]);
		await discover(d);
		const again = await discover(d);
		expect(again.candidates).toBe(0);
		expect(aiCalls()).toBe(1);
	});

	it('shows the AI error and leaves the articles for next time', async () => {
		const { d } = setup(
			{ 'https://inc42.com/feed/': rss(item('Acme Labs raises $2M seed', 'https://inc42.com/a')) },
			[]
		);
		d.extract = async () => Promise.reject(new Error('No AI is connected.'));
		const s = await discover(d);
		expect(s.aiError).toBe('No AI is connected.');
		expect(await d.seen(['https://inc42.com/a'])).toEqual(new Set());
	});
});
