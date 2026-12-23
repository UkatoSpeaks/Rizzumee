// Pure logic behind the Review screen, kept free of Svelte so it is easy to test.
import type { Draft, Fact, Person } from '#lib/types/index.js';
import {
	composeBody,
	fill,
	firstName,
	followUpTemplate,
	splitBody,
	type BodyParts
} from '#lib/template.js';
import { LINKEDIN_NOTE_MAX } from '#lib/gmail.js';
import { plainText } from '#lib/rich.js';

export interface Template {
	subject: string;
	body: string;
}

/** The body this draft is built from: the email template, the LinkedIn note, or the short follow-up. */
export function templateFor(
	d: Pick<Draft, 'channel' | 'type'>,
	s: { subject: string; body: string; linkedin: string }
): Template {
	if (d.channel === 'linkedin') return { subject: '', body: s.linkedin };
	return { subject: s.subject, body: d.type === 'follow_up' ? followUpTemplate(s.body) : s.body };
}

/** The editable copy of one draft. Changing it never touches the draft or the saved template. */
export interface Working extends BodyParts {
	/** Who the email is to; fills {first_name}. */
	name: string;
	to: string;
	subject: string;
	opening: string;
	/** The last opening the AI wrote, so a hand edit can be told apart from it. */
	aiOpening: string;
	/** The opening a rewrite replaced, for Restore. */
	previousOpening: string | null;
	/** The user ticked "I know this address is not verified". */
	unverifiedOk: boolean;
	/** The user ticked that writing to a second person at this company is on purpose. */
	secondOk: boolean;
}

type Fills = Pick<Draft, 'company' | 'role' | 'usefulPoint'>;

const varsFor = (name: string, d: Fills) => ({
	firstName: firstName(name),
	company: d.company,
	role: d.role,
	usefulPoint: d.usefulPoint
});

const partsFor = (tpl: Template, name: string, d: Fills) =>
	splitBody(fill(tpl.body, varsFor(name, d)));

export function startWorking(draft: Draft, tpl: Template): Working {
	return {
		...partsFor(tpl, draft.contact.name, draft),
		name: draft.contact.name,
		to: draft.contact.email,
		subject: draft.subject,
		opening: draft.opening,
		aiOpening: draft.opening,
		previousOpening: null,
		unverifiedOk: false,
		secondOk: false
	};
}

/** A new name refills the greeting, rest and subject, but never overwrites words the user typed there. */
export function renameWorking(w: Working, draft: Draft, tpl: Template, name: string): Working {
	const was = partsFor(tpl, w.name, draft);
	const now = partsFor(tpl, name, draft);
	const subj = (n: string) => fill(tpl.subject, varsFor(n, draft));
	return {
		...w,
		name,
		greeting: w.greeting === was.greeting ? now.greeting : w.greeting,
		rest: w.rest === was.rest ? now.rest : w.rest,
		subject: w.subject === subj(w.name) ? subj(name) : w.subject
	};
}

/** The exact email body that Approve saves. */
export function fullBody(w: Working): string {
	return composeBody(w, w.opening);
}

/** True when the opening holds words the user typed, so a rewrite must ask first. */
export function openingEdited(w: Working): boolean {
	return w.opening.trim() !== w.aiOpening.trim();
}

/** Swaps in a new AI opening and keeps the old one for Restore. */
export function applyRewrite(w: Working, opening: string): Working {
	return { ...w, opening, aiOpening: opening, previousOpening: w.opening };
}

/** Puts back the opening the last rewrite replaced. */
export function restoreOpening(w: Working): Working {
	if (w.previousOpening === null) return w;
	return { ...w, opening: w.previousOpening, previousOpening: null };
}

export const TICK_REASON = 'Tick the box to confirm you know this address is not verified.';
export const SECOND_REASON = 'Tick the box to confirm you want to write to a second person here.';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Why the email cannot be opened in Gmail or marked sent right now, or null. The first blocker wins. */
export function sendBlock(
	w: Working,
	draft: Draft,
	sendsLeft: number,
	dailyLimit: number
): string | null {
	const email = draft.channel === 'email';
	if (email && sendsLeft <= 0 && !draft.isSample)
		return `Daily limit reached: ${dailyLimit} of ${dailyLimit} sent today. Send more tomorrow.`;
	if (!w.name.trim()) return 'Add the name of the person you are writing to.';
	if (email && !EMAIL.test(w.to.trim())) return 'Add a valid email address in To.';
	if (email && !w.subject.trim()) return 'Add a subject.';
	if (!w.opening.trim()) return 'Write an opening, or rewrite it.';
	if (!email && plainText(fullBody(w)).length > LINKEDIN_NOTE_MAX)
		return `A LinkedIn note can be at most ${LINKEDIN_NOTE_MAX} characters. Shorten it.`;
	if (needsTick(w, draft) && !w.unverifiedOk) return TICK_REASON;
	if (draft.othersContacted.length > 0 && !w.secondOk) return SECOND_REASON;
	return null;
}

/** True when the address in To is not the verified one, so the tick is needed. Not for LinkedIn. */
export function needsTick(w: Working, draft: Draft): boolean {
	if (draft.channel !== 'email') return false;
	return !draft.contact.verified || w.to.trim() !== draft.contact.email;
}

export interface Segment {
	text: string;
	/** Index of the fact these words rest on, or null for plain text. */
	fact: number | null;
}

/** Splits the opening into plain runs and runs quoted from facts (case-insensitive, first match). */
export function highlightSegments(opening: string, facts: readonly Fact[]): Segment[] {
	const lower = opening.toLowerCase();
	const hits = facts
		.map((f, i) => {
			const at = f.quote ? lower.indexOf(f.quote.toLowerCase()) : -1;
			return { i, at, end: at + (f.quote?.length ?? 0) };
		})
		.filter((h) => h.at >= 0)
		.sort((a, b) => a.at - b.at);

	const out: Segment[] = [];
	let pos = 0;
	for (const h of hits) {
		if (h.at < pos) continue; // overlaps an earlier quote
		if (h.at > pos) out.push({ text: opening.slice(pos, h.at), fact: null });
		out.push({ text: opening.slice(h.at, h.end), fact: h.i });
		pos = h.end;
	}
	if (pos < opening.length) out.push({ text: opening.slice(pos), fact: null });
	return out;
}

/**
 * The draft's facts with the quote of whichever AI version the opening now holds, so switching
 * versions keeps the right words highlighted.
 */
export function factsWithQuotes(draft: Pick<Draft, 'facts' | 'versions'>, opening: string): Fact[] {
	const lower = opening.toLowerCase();
	return draft.facts.map((f) => {
		const quotes = [f.quote, ...(draft.versions ?? []).map((v) => v.factQuotes[String(f.id)])];
		const hit = quotes.find((q) => q && lower.includes(q.toLowerCase()));
		return hit && hit !== f.quote ? { ...f, quote: hit } : f;
	});
}

/** Which AI version the opening is right now, or -1 once the user has edited it. */
export function versionIndex(draft: Pick<Draft, 'versions'>, opening: string): number {
	return (draft.versions ?? []).findIndex((v) => v.opening.trim() === opening.trim());
}

/** What a revealed address does to To: fill an empty To, nothing if it is already there, else ask first. */
export function toAfterReveal(currentTo: string, found: string): 'fill' | 'same' | 'ask' {
	const now = currentTo.trim().toLowerCase();
	if (now === found.trim().toLowerCase()) return 'same';
	return now ? 'ask' : 'fill';
}

/**
 * Another person at this company: their name refills the greeting and subject (never words the
 * user typed there), To becomes their revealed address or empty, and the ticks start over.
 */
export function switchWorking(
	w: Working,
	draft: Draft,
	tpl: Template,
	person: Pick<Person, 'name' | 'email'>
): Working {
	return {
		...renameWorking(w, draft, tpl, person.name),
		to: person.email ?? '',
		unverifiedOk: false,
		secondOk: false
	};
}

export type ContactStep = 'website' | 'get' | 'searching' | 'found' | 'not_found';

/** Which part of the Contact section shows. The website comes first: finders need the domain. */
export function contactStep(
	draft: Pick<Draft, 'startup'>,
	person: Pick<Person, 'revealStatus' | 'email'> | null
): ContactStep {
	if (!draft.startup.domain) return 'website';
	if (person?.revealStatus === 'found' && person.email) return 'found';
	if (person?.revealStatus === 'searching') return 'searching';
	if (person?.revealStatus === 'not_found') return 'not_found';
	return 'get';
}
