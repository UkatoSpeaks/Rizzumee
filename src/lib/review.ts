// Pure logic behind the Review screen, kept free of Svelte so it is easy to test.
import type { Draft, Fact } from '#lib/types/index.js';

/** The editable copy of one draft. Changing it never touches the draft or the saved template. */
export interface Working {
	to: string;
	subject: string;
	opening: string;
	body: string;
	attachResume: boolean;
	/** The last opening the AI wrote, so a hand edit can be told apart from it. */
	aiOpening: string;
	/** The opening a rewrite replaced, for Restore. */
	previousOpening: string | null;
	/** How many sample rewrites have been used. */
	rewrites: number;
	/** The user ticked "I know this address is not verified". */
	unverifiedOk: boolean;
}

export function startWorking(draft: Draft, template: string): Working {
	return {
		to: draft.contact.email,
		subject: draft.subject,
		opening: draft.opening,
		// A copy of the template text: body edits stay in this email.
		body: template,
		attachResume: true,
		aiOpening: draft.opening,
		previousOpening: null,
		rewrites: 0,
		unverifiedOk: false
	};
}

/** True when the opening holds words the user typed, so a rewrite must ask first. */
export function openingEdited(w: Working): boolean {
	return w.opening.trim() !== w.aiOpening.trim();
}

/** Swaps in the next sample opening and keeps the old one for Restore. */
export function rewriteOpening(w: Working, draft: Draft): Working {
	const pool = [draft.opening, ...draft.rewrites];
	const next = pool[(w.rewrites + 1) % pool.length];
	return {
		...w,
		opening: next,
		aiOpening: next,
		previousOpening: w.opening,
		rewrites: w.rewrites + 1
	};
}

/** Puts back the opening the last rewrite replaced. */
export function restoreOpening(w: Working): Working {
	if (w.previousOpening === null) return w;
	return { ...w, opening: w.previousOpening, previousOpening: null };
}

export const TICK_REASON = 'Tick the box to confirm you know this address is not verified.';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Why Approve is not allowed right now, or null when it is. The first blocker wins. */
export function approveBlock(
	w: Working,
	draft: Draft,
	sendsLeft: number,
	dailyLimit: number
): string | null {
	if (sendsLeft <= 0)
		return `Daily limit reached: ${dailyLimit} of ${dailyLimit} sent today. Approve opens again tomorrow.`;
	if (!EMAIL.test(w.to.trim())) return 'Add a valid email address in To.';
	if (!w.subject.trim()) return 'Add a subject.';
	if (!w.opening.trim()) return 'Write an opening, or rewrite it.';
	if (needsTick(w, draft) && !w.unverifiedOk) return TICK_REASON;
	return null;
}

/** True when the address in To is not the verified one, so the tick is needed. */
export function needsTick(w: Working, draft: Draft): boolean {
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
