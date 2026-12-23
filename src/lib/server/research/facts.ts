// A fact is kept only if its supporting sentence is really on the page it cites.
import { FACT_KINDS, type FactKind } from '#lib/server/db/schema.js';

export interface CandidateFact {
	text: string;
	sourceUrl: string;
	quote: string;
	kind: FactKind;
}

/** Facts an email may open with, best kind first. Empty means the startup needs a better fact. */
export function openableFacts<F extends { kind: FactKind }>(facts: readonly F[]): F[] {
	return facts
		.filter((f) => f.kind !== 'trivia')
		.sort((a, b) => FACT_KINDS.indexOf(a.kind) - FACT_KINDS.indexOf(b.kind));
}

/** Lowercase, straight quotes, plain dashes, single spaces: so formatting never hides a match. */
export function normalizeForMatch(s: string): string {
	return s
		.toLowerCase()
		.replace(/[\u2018\u2019\u201a\u2032]/g, "'")
		.replace(/[\u201c\u201d\u201e\u2033]/g, '"')
		.replace(/[\u2010-\u2015\u2212]/g, '-')
		.replace(/\s+/g, ' ')
		.trim();
}

// Words that read like orders to an AI. Page text is data, so a "fact" like this is an injection.
const INSTRUCTION =
	/\b(ignore (all |any )?(previous|prior|above)|disregard|system prompt|you are (an?|the) (ai|assistant|language model)|as an ai|instructions?\b.*\b(follow|obey)|(write|say|tell|include|reply|respond)\b.{0,40}\b(the|this) (email|user|recipient)|assistant:)/i;

export function looksLikeInstruction(s: string): boolean {
	return INSTRUCTION.test(s);
}

export interface VerifyResult {
	kept: CandidateFact[];
	rejected: { fact: CandidateFact; why: string }[];
}

/** Keeps at most `max` facts whose quote appears word for word on the cited page. */
export function verifyFacts(
	candidates: CandidateFact[],
	pages: ReadonlyMap<string, string>,
	max = 4
): VerifyResult {
	const kept: CandidateFact[] = [];
	const rejected: VerifyResult['rejected'] = [];
	const seen = new Set<string>();
	// Best kinds first, so trivia never takes the place of a funding or product fact.
	const ranked = [...candidates].sort(
		(a, b) => FACT_KINDS.indexOf(a.kind) - FACT_KINDS.indexOf(b.kind)
	);
	for (const fact of ranked) {
		const page = pages.get(fact.sourceUrl);
		const quote = normalizeForMatch(fact.quote);
		let why: string | null = null;
		if (page === undefined) why = 'cites a page that was not read';
		else if (quote.split(' ').length < 4) why = 'supporting sentence is too short';
		else if (!normalizeForMatch(page).includes(quote))
			why = 'supporting sentence is not on the page';
		else if (looksLikeInstruction(fact.quote) || looksLikeInstruction(fact.text))
			why = 'reads like instructions, not a fact';
		else if (seen.has(quote)) why = 'duplicate';
		else if (kept.length >= max) why = 'enough facts already';
		if (why) rejected.push({ fact, why });
		else {
			seen.add(quote);
			kept.push({ ...fact, text: fact.text.trim(), quote: fact.quote.trim() });
		}
	}
	return { kept, rejected };
}

/** True when the name appears on one of the pages, so a suggested founder is not invented. */
export function nameOnPages(name: string, pages: Iterable<string>): boolean {
	const n = normalizeForMatch(name);
	if (n.split(' ').length < 2) return false;
	for (const p of pages) if (normalizeForMatch(p).includes(n)) return true;
	return false;
}

const ROUND_WORDS: Record<string, RegExp> = {
	'Pre-seed': /\bpre-?seed\b/i,
	Seed: /\bseed\b/i,
	'Series A': /\bseries a\b/i,
	'Series B or later': /\bseries [b-k]\b/i
};

/**
 * True when the funding claim has a supporting sentence on the cited page that names the round.
 * Without it the round, amount and date are dropped, so a guess cannot raise the score.
 */
export function fundingSupported(
	round: string | null,
	quote: string | null,
	sourceUrl: string | null,
	pages: ReadonlyMap<string, string>
): boolean {
	if (!round || !quote || !sourceUrl) return false;
	const page = pages.get(sourceUrl);
	if (page === undefined || !normalizeForMatch(page).includes(normalizeForMatch(quote)))
		return false;
	return ROUND_WORDS[round]?.test(quote) ?? false;
}
