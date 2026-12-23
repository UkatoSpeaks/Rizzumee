import { describe, expect, it } from 'vitest';
import { findWebsite, guessDomains, judgePage, MAX_GUESSES, type WebsiteDeps } from './website';

const page = (body: string, title = 'Green Aero') =>
	`<html><head><title>${title}</title></head><body>${body}</body></html>`;

const INPUT = {
	name: 'Green Aero',
	founders: ['Priya Nair'],
	description: 'electric drones for crop spraying on farms',
	rejected: []
};

const filler = 'We work with partners across many regions and keep learning every day. ';

function deps(pages: Record<string, string>, over: Partial<WebsiteDeps> = {}) {
	const asked: string[] = [];
	const d: WebsiteDeps = {
		otherArticles: async () => [],
		getPage: async (url) => {
			asked.push(url);
			const host = new URL(url).hostname;
			if (!(host in pages)) throw new Error('Could not find it.');
			return { url, html: pages[host] };
		},
		taken: async () => false,
		...over
	};
	return { d, asked };
}

describe('guessDomains', () => {
	it('tries the name on common endings, at most 8', () => {
		const g = guessDomains('Green Aero');
		expect(g.slice(0, 6)).toEqual([
			'greenaero.com',
			'greenaero.ai',
			'greenaero.in',
			'greenaero.io',
			'greenaero.co',
			'greenaero.tech'
		]);
		expect(g).toContain('greenaero.co.in');
		expect(g).toContain('green-aero.com');
		expect(guessDomains('Acme Labs Technologies Pvt Ltd').length).toBeLessThanOrEqual(MAX_GUESSES);
		expect(guessDomains('Acme Labs')).toContain('acme.com');
	});
});

describe('judgePage', () => {
	it('accepts a page with the name and a founder', () => {
		const html = page(`<p>Green Aero was started by Priya Nair. ${filler}</p>`);
		expect(judgePage({ url: 'https://greenaero.com/', html }, 'greenaero.com', INPUT).verdict).toBe(
			'match'
		);
	});

	it('accepts a page with the name and what the article says it does', () => {
		const html = page(`<p>Green Aero: electric drones for spraying crops on farms. ${filler}</p>`);
		expect(judgePage({ url: 'https://greenaero.ai/', html }, 'greenaero.ai', INPUT).verdict).toBe(
			'match'
		);
	});

	it('only asks when just the name matches', () => {
		const html = page(`<p>Green Aero makes travel bags. ${filler}</p>`);
		expect(judgePage({ url: 'https://greenaero.in/', html }, 'greenaero.in', INPUT).verdict).toBe(
			'name'
		);
	});

	it('never uses parked or for-sale domains, or a redirect to another site', () => {
		const parked = page(`<p>greenaero.com is for sale! Buy this domain today. ${filler}</p>`);
		expect(
			judgePage({ url: 'https://greenaero.com/', html: parked }, 'greenaero.com', INPUT).verdict
		).toBe('no');
		const moved = page(`<p>Green Aero by Priya Nair. ${filler}</p>`);
		expect(
			judgePage({ url: 'https://other.com/', html: moved }, 'greenaero.com', INPUT).verdict
		).toBe('no');
	});

	it('drops a page that does not name the company', () => {
		const html = page(`<p>Priya Nair's blog about drones for crop spraying. ${filler}</p>`, 'Blog');
		expect(judgePage({ url: 'https://greenaero.io/', html }, 'greenaero.io', INPUT).verdict).toBe(
			'no'
		);
	});
});

describe('findWebsite', () => {
	it('takes the link from another article about the same round first', async () => {
		const { d, asked } = deps(
			{},
			{
				otherArticles: async () => [
					{
						url: 'https://entrackr.com/green-aero',
						html: '<p>Green Aero (<a href="https://greenaero.co/">site</a>) raised.</p>'
					}
				]
			}
		);
		expect(await findWebsite(INPUT, d)).toEqual({
			kind: 'found',
			domain: 'greenaero.co',
			how: 'article'
		});
		expect(asked).toEqual([]);
	});

	it('accepts a guessed address only when the page backs it up', async () => {
		const { d } = deps({
			'greenaero.com': page(`<p>Domain for sale. Make an offer. ${filler}</p>`),
			'greenaero.ai': page(`<p>Green Aero, founded by Priya Nair. ${filler}</p>`)
		});
		expect(await findWebsite(INPUT, d)).toEqual({
			kind: 'found',
			domain: 'greenaero.ai',
			how: 'page'
		});
	});

	it('suggests a name-only match with its title and link', async () => {
		const { d } = deps({
			'greenaero.in': page(`<p>Green Aero makes travel bags. ${filler}</p>`, 'Green Aero Bags')
		});
		expect(await findWebsite(INPUT, d)).toEqual({
			kind: 'guess',
			domain: 'greenaero.in',
			title: 'Green Aero Bags',
			url: 'https://greenaero.in/'
		});
	});

	it('gives up after at most 8 addresses, skipping ones the user said no to', async () => {
		const { d, asked } = deps({});
		const r = await findWebsite({ ...INPUT, rejected: ['greenaero.com'] }, d);
		expect(r.kind).toBe('none');
		expect(asked.length).toBeLessThanOrEqual(MAX_GUESSES);
		expect(asked).not.toContain('https://greenaero.com/');
	});

	it('never takes a domain another startup already has', async () => {
		const { d } = deps(
			{ 'greenaero.com': page(`<p>Green Aero by Priya Nair. ${filler}</p>`) },
			{ taken: async (domain) => domain === 'greenaero.com' }
		);
		expect((await findWebsite(INPUT, d)).kind).toBe('none');
	});
});
