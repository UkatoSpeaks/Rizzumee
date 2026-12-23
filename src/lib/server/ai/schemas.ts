// Zod checks for every AI answer. The opening checks enforce AGENTS.md 7 "Email writing rules".
import { z } from 'zod';
import { FACT_KINDS } from '#lib/server/db/schema.js';

const nullableBool = z.boolean().nullable();

export const extractionSchema = z.object({
	name: z.string().trim().min(1).max(120),
	description: z.string().trim().max(300),
	location: z.string().trim().max(120).nullable(),
	round: z.enum(['Pre-seed', 'Seed', 'Series A', 'Series B or later']).nullable(),
	amountUsd: z.number().int().positive().max(5_000_000_000).nullable(),
	fundedDate: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/)
		.nullable(),
	fundingQuote: z.string().trim().max(600).nullable(),
	fundingSourceUrl: z.string().nullable(),
	teamSize: z.number().int().positive().max(1_000_000).nullable(),
	isAiProduct: nullableBool,
	isB2bSaas: nullableBool,
	hiring: nullableBool,
	remote: nullableBool,
	people: z
		.array(
			z.object({ name: z.string().trim().min(1), role: z.string().trim(), sourceUrl: z.string() })
		)
		.max(10),
	facts: z
		.array(
			z.object({
				text: z.string().trim().min(1).max(300),
				quote: z.string().trim().min(1).max(600),
				sourceUrl: z.string(),
				kind: z.enum(FACT_KINDS)
			})
		)
		.max(12)
});
export type Extraction = z.infer<typeof extractionSchema>;

const BANNED: [RegExp, string][] = [
	[/i hope this email finds you well/, 'I hope this email finds you well'],
	[/i was impressed by/, 'I was impressed by'],
	[/passionate/, 'passionate'],
	[/cutting[- ]edge/, 'cutting-edge'],
	[/revolutioni[sz]e/, 'revolutionize'],
	[/synergy/, 'synergy'],
	[/i saw that/, 'I saw that'],
	[/i also read/, 'I also read'],
	// The template already says who is writing and why.
	[/\bstudents?\b/, 'student'],
	[/\bintern(ship)?s?\b/, 'internship']
];
const EMOJI = /\p{Extended_Pictographic}/u;
const DASHES = /[\u2013\u2014]|\s--\s/;
const MAX_WORDS = 45;
/** Project names the opening may use even when the skills summary is empty (AGENTS.md 7). */
const OWN_PROJECTS = 'Kavach ApplyAI';

/** What the opening is checked against. None of it is sent to the AI except facts and skills. */
export interface OpeningContext {
	company: string;
	facts: readonly { text: string; quote: string }[];
	skills: string;
	/** The user's saved body template, so the opening cannot repeat it. */
	template: string;
}

const plain = (s: string) =>
	s
		.toLowerCase()
		.replace(/[\u2018\u2019]/g, "'")
		.replace(/[^a-z0-9'$%\s]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

const sentencesOf = (s: string) =>
	s
		.split(/(?<=[.!?])\s+|\n+/)
		.map((x) => x.trim())
		.filter(Boolean);

/** Names and numbers in the opening that no fact, the skills summary or the company name contains. */
function unsupported(opening: string, ctx: OpeningContext): string[] {
	const source = plain(
		[ctx.company, ctx.skills, OWN_PROJECTS, ...ctx.facts.flatMap((f) => [f.text, f.quote])].join(
			' '
		)
	).replace(/(\d),(\d)/g, '$1$2');
	const has = (t: string) => new RegExp(`(^|[^a-z0-9])${t}([^a-z0-9]|$)`).test(source);
	const out = new Set<string>();
	for (const sentence of sentencesOf(opening)) {
		// shortcut: a name that starts a sentence is not checked, since any word is capitalised there.
		const words = sentence.split(/\s+/).slice(1);
		for (const w of words) {
			const word = w.replace(/^[^\p{L}\d$]+|[^\p{L}\d%]+$/gu, '').replace(/['\u2019]s$/, '');
			if (!word || /^I(['\u2019]\w+)?$/.test(word)) continue;
			const isName = /^\p{Lu}/u.test(word);
			const number = word.replace(/,/g, '').match(/\d+(\.\d+)?/)?.[0];
			if (number && !has(number.replace('.', '\\.'))) out.add(word);
			else if (isName && !number && !has(plain(word))) out.add(word);
		}
	}
	return [...out];
}

/** Template sentences of 4 or more words that the opening repeats. */
function repeatsTemplate(opening: string, template: string): string[] {
	const said = plain(opening);
	return sentencesOf(template.replace(/\{[a-z_]+\}/gi, ' '))
		.map(plain)
		.filter((t) => t.split(' ').length >= 4 && said.includes(t));
}

/** Every rule the opening breaks; empty when it follows them all. */
export function openingProblems(opening: string, ctx?: OpeningContext): string[] {
	const problems: string[] = [];
	const lower = opening.toLowerCase().replace(/\u2019/g, "'");
	for (const [re, name] of BANNED) if (re.test(lower)) problems.push(`uses "${name}"`);
	if (DASHES.test(opening)) problems.push('uses a dash');
	if (EMOJI.test(opening)) problems.push('uses an emoji');
	if (sentencesOf(opening).length !== 2) problems.push('must be exactly 2 sentences');
	const words = opening.trim().split(/\s+/).length;
	if (words > MAX_WORDS) problems.push(`is ${words} words, at most ${MAX_WORDS}`);
	if (ctx) {
		for (const t of repeatsTemplate(opening, ctx.template))
			problems.push(`repeats the template sentence "${t}"`);
		const extra = unsupported(opening, ctx);
		if (extra.length)
			problems.push(`says ${extra.join(', ')}, which is not in the facts or the skills summary`);
	}
	return problems;
}

/** The opening answer, checked against the rules and the facts that were offered. */
export function openingSchema(ctx: OpeningContext & { factIds: readonly number[] }) {
	return z
		.object({
			opening: z.string().trim().min(1),
			uses: z.array(z.object({ factId: z.number().int(), words: z.string().trim().min(1) })).max(10)
		})
		.superRefine((v, issue) => {
			for (const p of openingProblems(v.opening, ctx))
				issue.addIssue({ code: 'custom', message: `Opening ${p}` });
			if (new Set(v.uses.map((u) => u.factId)).size !== 1)
				issue.addIssue({ code: 'custom', message: 'Opening must rest on exactly one fact' });
			for (const u of v.uses) {
				if (!ctx.factIds.includes(u.factId))
					issue.addIssue({ code: 'custom', message: `Uses unknown fact ${u.factId}` });
				if (!v.opening.toLowerCase().includes(u.words.toLowerCase()))
					issue.addIssue({ code: 'custom', message: 'Quoted words are not in the opening' });
			}
		});
}

const quote = z.string().trim().max(800);

export const fundingSchema = z.object({
	deals: z
		.array(
			z.object({
				article: z.number().int(),
				company: z.string().trim().min(1).max(120),
				companyQuote: quote,
				round: z
					.enum(['Pre-seed', 'Seed', 'Pre-Series A', 'Series A', 'Series B or later', 'Other'])
					.nullable(),
				roundQuote: quote.nullable(),
				amountText: z.string().trim().max(60).nullable(),
				amountUsd: z.number().positive().max(5_000_000_000).nullable(),
				amountQuote: quote.nullable(),
				/** What the startup makes, in a few words, so its website can be recognised. */
				whatItDoes: z.string().trim().max(200).nullish(),
				whatItDoesQuote: quote.nullish(),
				founders: z
					.array(
						z.object({
							name: z.string().trim().min(1).max(120),
							role: z.string().trim().max(120),
							quote
						})
					)
					.max(6)
			})
		)
		.max(20)
});
export type FundingExtraction = z.infer<typeof fundingSchema>;
