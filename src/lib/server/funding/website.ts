// Finds a startup's website when its article had no clear link: other articles first, then likely
// addresses. A site is only accepted when its page backs it up; a name-only match asks the user.
import { htmlToText } from '#lib/server/research/extract.js';
import { nameKey, pickWebsite } from './match';

export const MAX_GUESSES = 8;
const TLDS = ['com', 'ai', 'in', 'io', 'co', 'tech', 'co.in'];

export interface WebsiteInput {
	name: string;
	founders: readonly string[];
	/** What the article says it does; may be empty. */
	description: string;
	/** Domains the user said are not this company. */
	rejected: readonly string[];
}

export interface WebsiteDeps {
	/** Other saved articles that mention the company: their HTML and URL. */
	otherArticles(name: string): Promise<{ url: string; html: string }[]>;
	getPage(url: string): Promise<{ url: string; html: string }>;
	/** True when another startup in the list already has this domain. */
	taken(domain: string): Promise<boolean>;
}

export type WebsiteResult =
	| { kind: 'found'; domain: string; how: 'article' | 'page' }
	| { kind: 'guess'; domain: string; title: string; url: string }
	| { kind: 'none'; tried: number };

/** Likely addresses from the name, at most 8: "Green Aero" -> greenaero.com, .ai, ... .co.in, green-aero.com. */
export function guessDomains(name: string): string[] {
	const words = name
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9 ]/g, ' ')
		.split(/\s+/)
		.filter(Boolean);
	const joined = words.join('');
	const out = TLDS.map((t) => `${joined}.${t}`);
	const key = nameKey(name);
	// "Acme Labs" -> acme.com too, since sites often drop the suffix.
	if (key && key !== joined) out.push(`${key}.com`, `${key}.ai`);
	if (words.length > 1) out.push(`${words.join('-')}.com`);
	return [...new Set(out)]
		.filter((d) => /^[a-z0-9-]+\.(co\.in|[a-z]+)$/.test(d))
		.slice(0, MAX_GUESSES);
}

const PARKED =
	/domain (name )?(is |may be )?for sale|buy this domain|this domain (is|may be) (for sale|available)|domain is available|make an offer|parked (free|domain|by)|domain parking|hugedomains|sedo(parking)?\b|dan\.com|afternic|godaddy\.com\/domain|is available for purchase|related searches/i;

/** Lowercase words separated by single spaces, so matching ignores punctuation and accents. */
const plain = (s: string) =>
	s
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

const hostOf = (url: string) => new URL(url).hostname.toLowerCase().replace(/^www\./, '');

const STOP = new Set(
	'about after their there which these those other where while startup company platform based founded raised funding round million crore investors using helps offers provides solutions services products customers india indian across through within'.split(
		' '
	)
);

/** Words worth matching from the article's description: 5+ letters, not filler, not the name. */
function keywords(description: string, name: string): string[] {
	const nameWords = new Set(plain(name).split(' '));
	return [
		...new Set(
			plain(description)
				.split(' ')
				.filter((w) => w.length >= 5 && !STOP.has(w) && !nameWords.has(w))
		)
	];
}

/** How well a fetched page matches the startup: 'match' to accept, 'name' to ask, 'no' to drop. */
export function judgePage(
	page: { url: string; html: string },
	candidate: string,
	input: WebsiteInput
): { verdict: 'match' | 'name' | 'no'; title: string } {
	const { title, text } = htmlToText(page.html, page.url);
	const all = plain(`${title} ${text}`);
	// A redirect to another domain is a different site (or a parking page), never this one.
	if (hostOf(page.url) !== candidate.replace(/^www\./, '')) return { verdict: 'no', title };
	if (PARKED.test(`${title} ${text}`) || all.length < 80) return { verdict: 'no', title };
	const name = plain(input.name);
	const compactName = nameKey(input.name);
	const hasName =
		(name.length > 0 && ` ${all} `.includes(` ${name} `)) ||
		(compactName.length >= 5 && all.replace(/ /g, '').includes(compactName));
	if (!hasName) return { verdict: 'no', title };
	const founder = input.founders.some((f) => {
		const n = plain(f);
		return n.includes(' ') && ` ${all} `.includes(` ${n} `);
	});
	const words = keywords(input.description, input.name);
	const hits = words.filter((w) => ` ${all} `.includes(` ${w} `)).length;
	const describes = words.length >= 2 && hits >= Math.min(3, words.length);
	return { verdict: founder || describes ? 'match' : 'name', title };
}

export async function findWebsite(input: WebsiteInput, deps: WebsiteDeps): Promise<WebsiteResult> {
	const rejected = new Set(input.rejected);
	// a. Another outlet's report of the same round may link the site.
	for (const a of await deps.otherArticles(input.name)) {
		const { links } = htmlToText(a.html, a.url);
		const domain = pickWebsite(input.name, links, hostOf(a.url));
		if (domain && !rejected.has(domain) && !(await deps.taken(domain)))
			return { kind: 'found', domain, how: 'article' };
	}
	// b. Likely addresses, read with the safe fetcher.
	let guess: WebsiteResult | null = null;
	const candidates = guessDomains(input.name).filter((d) => !rejected.has(d));
	for (const domain of candidates) {
		let page: { url: string; html: string };
		try {
			page = await deps.getPage(`https://${domain}/`);
		} catch {
			continue; // no such site, blocked, or not a web page
		}
		const { verdict, title } = judgePage(page, domain, input);
		if (verdict === 'no' || (await deps.taken(domain))) continue;
		if (verdict === 'match') return { kind: 'found', domain, how: 'page' };
		guess ??= { kind: 'guess', domain, title: title || domain, url: page.url };
	}
	return guess ?? { kind: 'none', tried: candidates.length };
}
