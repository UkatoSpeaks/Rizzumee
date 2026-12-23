// Researches one pasted startup: read pages, extract, check facts, score, save. Yields live steps.
import type { ScoreReasonRow, Signals } from '#lib/server/db/schema.js';
import type { AiResult } from '#lib/server/ai/ask.js';
import type { PageForAi } from '#lib/server/ai/prompts/extract.js';
import type { Extraction } from '#lib/server/ai/schemas.js';
import { calculateScore } from '#lib/server/pipeline/score.js';
import { nameKey, personLinkedin, companyLinkedin } from '#lib/server/funding/match.js';
import { guessedCareersPages, htmlToText, isJobBoard, pageName, pickSubpages } from './extract';
import type { FetchedPage } from './fetch';
import { fundingSupported, nameOnPages, verifyFacts, type CandidateFact } from './facts';
import { BlockedUrlError, normalizeDomain, parsePublicUrl } from './safe-url';

/**
 * Up to 8 pages: the funding article, home, up to 4 subpages, a guessed careers page and a job
 * board. The prompt caps the total text, so more pages never means a bigger AI request.
 */
const MAX_SUBPAGES = 4;

export type ResearchStep = 'reading' | 'facts' | 'scoring';

export type ResearchEvent =
	| { type: 'step'; step: ResearchStep; detail?: string }
	| { type: 'unreadable'; pages: { url: string; reason: string }[] }
	| { type: 'error'; message: string }
	| {
			type: 'done';
			startupId: number;
			name: string;
			score: number;
			facts: number;
			rejected: number;
			/** Which model extracted, how many requests it took, and why the main model was skipped. */
			model: string;
			requests: number;
			cached: boolean;
			fallback: string | null;
	  };

export interface ResearchInput {
	website: string;
	articleUrl?: string;
	/** Text the user pasted for a page that could not be read, by URL. Empty string skips the page. */
	pasted?: Record<string, string>;
	/** Go on with the pages that could be read instead of asking for pasted text. */
	skipUnreadable?: boolean;
}

export interface NewStartupRecord {
	name: string;
	domain: string;
	description: string;
	location: string | null;
	round: string | null;
	amountUsd: number | null;
	fundedAt: Date | null;
	sourceUrl: string;
	score: number;
	scoreReasons: ScoreReasonRow[];
	signals: Signals;
	aiModel: string;
	facts: (CandidateFact & { sourceName: string })[];
	/** Founders first, then the rest of the team named on the pages. */
	people: Person[];
	nameKey: string;
	linkedinUrl: string | null;
	siteEmails: string[];
}

export interface Person {
	name: string;
	role: string;
	/** Only a link printed on the startup's own pages or the article. */
	linkedinUrl: string | null;
	isFounder: boolean;
}

export interface ResearchDeps {
	getPage(url: string): Promise<FetchedPage>;
	extract(pages: PageForAi[]): Promise<AiResult<Extraction>>;
	findByDomain(domain: string): Promise<{ id: number; name: string } | null>;
	save(record: NewStartupRecord): Promise<number>;
	now(): Date;
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

// "Founder's Office" and "Chief of Staff to the Founder" are staff roles that name the founder.
const NOT_FOUNDER =
	/founders?['\u2019]?s?\s+office|office of (the )?(co-?)?founders?|chief of staff|\bto (the )?(co-?)?founders?\b/gi;

/** True only for founders and co-founders. A CEO or CTO title alone does not make one. */
export function isFounderRole(role: string): boolean {
	return /founder/i.test(role.replace(NOT_FOUNDER, ' '));
}

/** List order: founders, then a CEO or CTO, then everyone else. */
export function personRank(p: { role: string; isFounder: boolean }): number {
	if (p.isFounder) return 0;
	return /\b(ceo|cto)\b|chief (executive|technology) officer/i.test(p.role) ? 1 : 2;
}

/** Everyone named on the pages, in personRank order, with LinkedIn links taken only from those pages. */
export function peopleFrom(
	people: { name: string; role: string }[],
	links: readonly string[]
): Person[] {
	const seen = new Set<string>();
	return people
		.filter((p) => !seen.has(p.name.toLowerCase()) && seen.add(p.name.toLowerCase()))
		.map((p) => ({
			name: p.name,
			role: p.role,
			linkedinUrl: personLinkedin(p.name, links),
			isFounder: isFounderRole(p.role)
		}))
		.sort((a, b) => personRank(a) - personRank(b));
}

/** Work addresses printed on the site: mailto links and plain text, on the startup's domain only. */
export function emailsOnSite(
	texts: Iterable<string>,
	links: readonly string[],
	domain: string
): string[] {
	const found = new Set<string>();
	const re = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
	const add = (e: string) => {
		const email = e.toLowerCase().replace(/[.]+$/, '');
		const host = email.split('@')[1] ?? '';
		if (host === domain || host.endsWith(`.${domain}`)) found.add(email);
	};
	for (const l of links)
		if (l.toLowerCase().startsWith('mailto:')) add(decodeURIComponent(l.slice(7).split('?')[0]));
	for (const t of texts) for (const m of t.matchAll(re)) add(m[0]);
	return [...found];
}

export async function* research(
	input: ResearchInput,
	deps: ResearchDeps
): AsyncGenerator<ResearchEvent, void, undefined> {
	let home: URL;
	let domain: string;
	let article: URL | null = null;
	try {
		home = parsePublicUrl(input.website);
		domain = normalizeDomain(input.website);
		if (input.articleUrl?.trim()) article = parsePublicUrl(input.articleUrl);
	} catch (e) {
		yield { type: 'error', message: errorText(e) };
		return;
	}

	const existing = await deps.findByDomain(domain);
	if (existing) {
		yield { type: 'error', message: `${existing.name} is already in your list (${domain}).` };
		return;
	}

	yield { type: 'step', step: 'reading', detail: home.hostname };
	const pasted = input.pasted ?? {};
	const pages = new Map<string, PageForAi>();
	const allLinks: string[] = [];
	const unreadable: { url: string; reason: string }[] = [];

	/** Reads one page, or uses pasted text. Returns its links, or null when it could not be read. */
	async function read(
		url: string,
		askIfFails: boolean,
		name = pageName(url, home.href)
	): Promise<string[] | null> {
		if (pages.has(url)) return [];
		if (url in pasted) {
			if (pasted[url].trim()) pages.set(url, { url, name, text: pasted[url].trim() });
			return [];
		}
		try {
			const got = await deps.getPage(url);
			const { text, links } = htmlToText(got.html, got.url);
			// shortcut: job boards built only with JavaScript (often Ashby) land here and are skipped.
			if (text.length < 80)
				throw new Error('The page has almost no readable text (it may need JavaScript).');
			pages.set(url, { url, name, text });
			allLinks.push(...links);
			return links;
		} catch (e) {
			// A blocked address is never offered for pasting: it is not a page we should cite.
			if (e instanceof BlockedUrlError) throw e;
			if (askIfFails) unreadable.push({ url, reason: errorText(e) });
			return null;
		}
	}

	const isCareers = (url: string) => pages.get(url)?.name === 'Careers page';
	try {
		// The article goes first: the AI takes round, amount and date from it before the site.
		if (article) await read(article.href, true, 'Funding article');
		const links = await read(home.href, true);
		const careersLinks: string[] = [];
		for (const sub of pickSubpages(links ?? [], home.href, MAX_SUBPAGES)) {
			const found = await read(sub, false);
			if (found && isCareers(sub)) careersLinks.push(...found);
		}
		if (links !== null && ![...pages.keys()].some(isCareers))
			for (const guess of guessedCareersPages(home.href)) {
				const found = await read(guess, false);
				if (found) {
					careersLinks.push(...found);
					break;
				}
			}
		// A careers page often only links out to the job board that lists the roles.
		const board = careersLinks.find(isJobBoard);
		if (board && ![...pages.keys()].some(isJobBoard)) await read(board, false);
	} catch (e) {
		yield { type: 'error', message: errorText(e) };
		return;
	}

	if (unreadable.length > 0 && !(input.skipUnreadable && pages.size > 0)) {
		yield { type: 'unreadable', pages: unreadable };
		return;
	}
	if (pages.size === 0) {
		yield { type: 'error', message: 'No page could be read, so there is nothing to learn from.' };
		return;
	}

	yield {
		type: 'step',
		step: 'facts',
		detail: `${pages.size} ${pages.size === 1 ? 'page' : 'pages'} read`
	};
	let result: AiResult<Extraction>;
	try {
		result = await deps.extract([...pages.values()]);
	} catch (e) {
		yield { type: 'error', message: errorText(e) };
		return;
	}
	const x = result.data;
	const texts = new Map([...pages].map(([url, p]) => [url, p.text]));
	const { kept, rejected } = verifyFacts(x.facts, texts);
	const people = peopleFrom(
		x.people.filter((p) => nameOnPages(p.name, texts.values())),
		allLinks
	);
	// The funding article's own text is not the startup's site, so its emails are left out.
	const siteTexts = [...pages.values()]
		.filter((p) => p.name !== 'Funding article')
		.map((p) => p.text);

	yield { type: 'step', step: 'scoring' };
	const funded = fundingSupported(x.round, x.fundingQuote, x.fundingSourceUrl, texts);
	const round = funded ? x.round : null;
	const fundedAt = funded && x.fundedDate ? new Date(`${x.fundedDate}T00:00:00Z`) : null;
	const signals: Signals = {
		isAiProduct: x.isAiProduct,
		isB2bSaas: x.isB2bSaas,
		teamSize: x.teamSize,
		hiring: x.hiring,
		remote: x.remote
	};
	const validDate = fundedAt && !Number.isNaN(fundedAt.getTime()) ? fundedAt : null;
	const { score, reasons } = calculateScore({ ...signals, round, fundedAt: validDate }, deps.now());

	let startupId: number;
	try {
		startupId = await deps.save({
			name: x.name,
			domain,
			description: x.description,
			location: x.location,
			round,
			amountUsd: funded ? x.amountUsd : null,
			fundedAt: validDate,
			sourceUrl: (funded && x.fundingSourceUrl) || (article?.href ?? home.href),
			score,
			scoreReasons: reasons,
			signals,
			aiModel: result.model,
			facts: kept.map((f) => ({ ...f, sourceName: pages.get(f.sourceUrl)?.name ?? 'Site page' })),
			people,
			nameKey: nameKey(x.name),
			linkedinUrl: companyLinkedin(x.name, allLinks),
			siteEmails: emailsOnSite(siteTexts, allLinks, domain)
		});
	} catch (e) {
		yield { type: 'error', message: `Could not save: ${errorText(e)}` };
		return;
	}
	yield {
		type: 'done',
		startupId,
		name: x.name,
		score,
		facts: kept.length,
		rejected: rejected.length,
		model: result.model,
		requests: result.requests,
		cached: result.cached,
		fallback: result.fallback
	};
}
