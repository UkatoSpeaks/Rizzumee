// Zod checks for every AI answer. The opening checks enforce AGENTS.md 7 "Email writing rules".
import { z } from 'zod';
import { FACT_KINDS } from '#lib/server/db/schema.js';
import { STYLE_EXAMPLE } from './prompts/opening';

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
	// Praise says nothing about the problem, so it makes the opening generic.
	[/great approach/, 'great approach'],
	[/impressive/, 'impressive'],
	[/love what/, 'love what'],
	[/exciting/, 'exciting'],
	[/interesting/, 'interesting'],
	// The template already says who is writing and why.
	[/\bstudents?\b/, 'student'],
	[/\bintern(ship)?s?\b/, 'internship']
];
const EMOJI = /\p{Extended_Pictographic}/u;
const DASHES = /[\u2013\u2014]|\s--\s/;
const MAX_WORDS = 50;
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

const STOPWORDS = new Set(
	'that this with from have what when they their them your about into also just like make made most only than then there these those which while would could should built build used uses using work works'.split(
		' '
	)
);
const words4 = (s: string) =>
	plain(s)
		.split(' ')
		.filter((w) => w.length >= 4 && !STOPWORDS.has(w));

/**
 * Sentence 2 must rest on one real thing from the skills summary, or say why the problem
 * interests the sender. A shared word is the cheapest honest signal of that.
 */
function sentence2Connects(opening: string, skills: string): boolean {
	const second = sentencesOf(opening)[1] ?? '';
	if (/\binterests? me\b|\bcurious\b/i.test(second)) return true;
	const known = new Set(words4(`${skills} ${OWN_PROJECTS}`));
	return words4(second).some((w) => known.has(w));
}

/**
 * True when the opening copies a run of 6 words from the style example. A run the skills summary
 * also says is the sender's own words, so describing a project honestly is never blocked.
 */
function copiesExample(opening: string, skills = ''): boolean {
	const ex = plain(STYLE_EXAMPLE).split(' ');
	const said = ` ${plain(opening)} `;
	const own = ` ${plain(skills)} `;
	for (let i = 0; i + 6 <= ex.length; i++) {
		const run = ` ${ex.slice(i, i + 6).join(' ')} `;
		if (said.includes(run) && !own.includes(run)) return true;
	}
	return false;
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
	if (copiesExample(opening, ctx?.skills)) problems.push('copies the style example');
	if (ctx) {
		for (const t of repeatsTemplate(opening, ctx.template))
			problems.push(`repeats the template sentence "${t}"`);
		if (!sentence2Connects(opening, ctx.skills))
			problems.push(
				'sentence 2 must name one real thing from the skills summary, or say why the problem interests the sender'
			);
		const extra = unsupported(opening, ctx);
		if (extra.length)
			problems.push(`says ${extra.join(', ')}, which is not in the facts or the skills summary`);
	}
	return problems;
}

/** The opening answer, checked against the rules and the facts that were offered. */
const opening = z.object({
	angle: z.string().trim().min(1).max(80),
	opening: z.string().trim().min(1),
	uses: z.array(z.object({ factId: z.number().int(), words: z.string().trim().min(1) })).max(10)
});
export type OpeningVersion = z.infer<typeof opening>;

/** Two openings with different angles, each checked against the rules and the facts offered. */
export function openingSchema(ctx: OpeningContext & { factIds: readonly number[] }) {
	return z.object({ versions: z.array(opening).length(2) }).superRefine(({ versions }, issue) => {
		versions.forEach((v, i) => {
			const name = `Version ${i + 1}`;
			for (const p of openingProblems(v.opening, ctx))
				issue.addIssue({ code: 'custom', message: `${name} ${p}` });
			if (new Set(v.uses.map((u) => u.factId)).size !== 1)
				issue.addIssue({ code: 'custom', message: `${name} must rest on exactly one fact` });
			for (const u of v.uses) {
				if (!ctx.factIds.includes(u.factId))
					issue.addIssue({ code: 'custom', message: `${name} uses unknown fact ${u.factId}` });
				if (!v.opening.toLowerCase().includes(u.words.toLowerCase()))
					issue.addIssue({ code: 'custom', message: `${name} quotes words not in it` });
			}
		});
		const [a, b] = versions.map((v) => plain(sentencesOf(v.opening)[0] ?? ''));
		if (a !== undefined && a === b)
			issue.addIssue({ code: 'custom', message: 'The 2 versions need different angles' });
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

const MAX_POINT_WORDS = 30;

/** Every rule a {useful_point} sentence breaks; empty when it follows them all. */
export function usefulPointProblems(
	point: string,
	skill: string,
	ctx: Omit<OpeningContext, 'template'>
): string[] {
	const problems: string[] = [];
	const lower = point.toLowerCase().replace(/\u2019/g, "'");
	for (const [re, name] of BANNED) if (re.test(lower)) problems.push(`uses "${name}"`);
	if (DASHES.test(point)) problems.push('uses a dash');
	if (EMOJI.test(point)) problems.push('uses an emoji');
	if (sentencesOf(point).length !== 1) problems.push('must be one sentence');
	const words = point.trim().split(/\s+/).length;
	if (words > MAX_POINT_WORDS) problems.push(`is ${words} words, at most ${MAX_POINT_WORDS}`);
	// The skill must be the sender's own words, and the point must actually use it.
	if (!plain(`${ctx.skills} ${OWN_PROJECTS}`).includes(plain(skill)))
		problems.push(`names "${skill}", which is not in the skills summary`);
	const known = new Set(words4(skill));
	if (known.size && !words4(point).some((w) => known.has(w)))
		problems.push('does not use the skill it names');
	const extra = unsupported(point, { ...ctx, template: '' });
	if (extra.length)
		problems.push(`says ${extra.join(', ')}, which is not in the facts or the skills summary`);
	return problems;
}

/** One point resting on one offered fact, or null with the reason nothing honest fits. */
export function usefulSchema(
	ctx: Omit<OpeningContext, 'template'> & { factIds: readonly number[] }
) {
	return z
		.object({
			point: z.string().trim().min(1).nullable(),
			factId: z.number().int().nullable(),
			skill: z.string().trim().nullable(),
			reason: z.string().trim().max(200)
		})
		.superRefine((v, issue) => {
			if (v.point === null) return;
			if (v.factId === null || !ctx.factIds.includes(v.factId))
				issue.addIssue({ code: 'custom', message: 'The point must rest on one offered fact' });
			if (!v.skill) issue.addIssue({ code: 'custom', message: 'The point must name its skill' });
			for (const p of usefulPointProblems(v.point, v.skill ?? '', ctx))
				issue.addIssue({ code: 'custom', message: `The point ${p}` });
		});
}
