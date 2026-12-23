// Turns fetched HTML into plain visible text. Page text is data for the AI, never instructions.
import { load } from 'cheerio';

const BLOCK =
	'p,div,section,article,li,h1,h2,h3,h4,h5,h6,br,tr,header,footer,main,aside,blockquote';
// Hidden text is a common place for prompt injection, and a reader would never see it anyway.
const HIDDEN =
	'script,style,noscript,svg,template,iframe,object,input,select,textarea,[hidden],[aria-hidden="true"],[style*="display:none"],[style*="display: none"],[style*="visibility:hidden"],[style*="visibility: hidden"]';

export interface PageText {
	title: string;
	text: string;
	links: string[];
}

export function htmlToText(html: string, baseUrl: string): PageText {
	const $ = load(html);
	const title = $('title').first().text().trim();
	const links = $('a[href]')
		.map((_, a) => {
			try {
				return new URL($(a).attr('href') ?? '', baseUrl).href;
			} catch {
				return null;
			}
		})
		.get()
		.filter((x): x is string => typeof x === 'string');
	$(HIDDEN).remove();
	$(BLOCK).each((_, el) => {
		$(el).prepend('\n').append('\n');
	});
	const text = ($('body').length ? $('body').text() : $.root().text())
		.replace(/[ \t\u00a0]+/g, ' ')
		.replace(/\s*\n\s*/g, '\n')
		.trim();
	return { title, text, links };
}

const PAGE_KINDS: [RegExp, string][] = [
	[/\/(about|company|story|mission)\b/i, 'About page'],
	[/\/(team|people|founders|leadership)\b/i, 'Team page'],
	[/\/(careers|jobs|join|hiring|work-with-us)\b/i, 'Careers page'],
	[/\/(product|features|platform|solutions|how-it-works)\b/i, 'Product page']
];

// Hosted job boards. A careers link often points to one of these instead of a page on the site.
const JOB_BOARDS =
	/(^|\.)(greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|breezy\.hr|recruitee\.com|teamtailor\.com|bamboohr\.com|smartrecruiters\.com|personio\.(de|com)|wellfound\.com|keka\.com|zohorecruit\.(com|in))$/i;

export function isJobBoard(url: string): boolean {
	try {
		return JOB_BOARDS.test(new URL(url).hostname);
	} catch {
		return false;
	}
}

const CAREERS = PAGE_KINDS.findIndex(([, name]) => name === 'Careers page');

/**
 * Picks up to `max` links to about, team, careers and product pages, one per kind first.
 * Same-site only, except a job board link, which counts as the careers page.
 */
export function pickSubpages(links: string[], home: string, max: number): string[] {
	const site = new URL(home);
	const host = site.hostname.replace(/^www\./, '');
	const seen = new Set<string>([site.origin + site.pathname.replace(/\/$/, '')]);
	const byKind = PAGE_KINDS.map(() => [] as string[]);
	for (const link of links) {
		const u = new URL(link);
		u.hash = '';
		u.search = '';
		const key = u.origin + u.pathname.replace(/\/$/, '');
		if (seen.has(key)) continue;
		const board = isJobBoard(u.href);
		if (!board && u.hostname.replace(/^www\./, '') !== host) continue;
		const kind = board ? CAREERS : PAGE_KINDS.findIndex(([re]) => re.test(u.pathname));
		if (kind === -1) continue;
		seen.add(key);
		// A job board lists the real openings, so it goes ahead of a same-site careers page.
		if (board) byKind[kind].unshift(u.href);
		else byKind[kind].push(u.href);
	}
	const out: string[] = [];
	for (let round = 0; out.length < max && byKind.some((k) => k.length > round); round++)
		for (const k of byKind) if (k[round] && out.length < max) out.push(k[round]);
	return out;
}

/** Same-site paths to try when the home page links to no careers page at all. */
export function guessedCareersPages(home: string): string[] {
	const origin = new URL(home).origin;
	return [`${origin}/careers`, `${origin}/jobs`];
}

export function pageName(url: string, home: string): string {
	const u = new URL(url);
	if (isJobBoard(url)) return 'Careers page';
	if (u.hostname.replace(/^www\./, '') !== new URL(home).hostname.replace(/^www\./, ''))
		return `Article on ${u.hostname.replace(/^www\./, '')}`;
	if (u.pathname === '/' || u.pathname === '') return 'Home page';
	return PAGE_KINDS.find(([re]) => re.test(u.pathname))?.[1] ?? 'Site page';
}
