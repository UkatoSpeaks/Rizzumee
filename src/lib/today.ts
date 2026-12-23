// Pure logic behind the Today screen, kept free of Svelte so it is easy to test.
import type { Decision, ScoreReason } from '#lib/types/index.js';

export type TodayAction = 'keep' | 'skip' | 'undo' | 'next' | 'prev';

/** The next undecided id after `fromId`, wrapping to the start; null when nothing is left. */
export function nextUndecided(
	order: readonly string[],
	isDecided: (id: string) => boolean,
	fromId: string
): string | null {
	const start = order.indexOf(fromId);
	for (let i = 1; i <= order.length; i++) {
		const id = order[(start + i) % order.length];
		if (!isDecided(id)) return id;
	}
	return null;
}

/** Moves one step through `ids` without wrapping, so the arrows stop at the ends. */
export function stepThrough(
	ids: readonly string[],
	current: string | null,
	dir: 1 | -1
): string | null {
	if (ids.length === 0) return null;
	const at = current === null ? -1 : ids.indexOf(current);
	if (at === -1) return ids[0];
	return ids[Math.min(ids.length - 1, Math.max(0, at + dir))];
}

const KEYS: Record<string, TodayAction> = {
	k: 'keep',
	s: 'skip',
	u: 'undo',
	ArrowDown: 'next',
	ArrowUp: 'prev'
};

interface KeyLike {
	key: string;
	metaKey: boolean;
	ctrlKey: boolean;
	altKey: boolean;
	target: EventTarget | null;
}

interface ElementLike {
	tagName?: string;
	isContentEditable?: boolean;
}

/** True when the key press belongs to a text field, so shortcuts must stay out of the way. */
export function isTypingTarget(target: EventTarget | null): boolean {
	if (!target || typeof target !== 'object') return false;
	const el = target as ElementLike;
	const tag = el.tagName?.toUpperCase();
	return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
}

/** Maps a key press to a Today action, or null when it should be left alone. */
export function keyToAction(e: KeyLike, dialogOpen = false): TodayAction | null {
	if (dialogOpen || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return null;
	const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
	return KEYS[key] ?? null;
}

export function tally(decisions: Readonly<Record<string, Decision>>) {
	const values = Object.values(decisions);
	return {
		kept: values.filter((d) => d === 'kept').length,
		skipped: values.filter((d) => d === 'skipped').length
	};
}

export type Match = 'good' | 'maybe' | 'not';

/**
 * The stamp on a clipping, from known reasons only: unknowns count for nothing, so missing
 * information can never raise the match (the number score gives unknowns half points, for sorting).
 */
export function matchOf(reasons: readonly ScoreReason[]): Match {
	const fits = reasons.filter((r) => r.fits === true).length;
	const misses = reasons.filter((r) => r.fits === false).length;
	if (misses >= 2 || misses > fits) return 'not';
	if (fits >= 3 && misses === 0) return 'good';
	return 'maybe';
}

export const MATCH_LABEL: Record<Match, string> = {
	good: 'Good match',
	maybe: 'Maybe',
	not: 'Not your area'
};

/** "Series A" stays as written; "Seed" reads "seed round". */
const roundPhrase = (round: string) =>
	/series/i.test(round) ? round : `${round.toLowerCase()} round`;

/** A news headline: "{company} raises {amount} {round}". `marked` is the highlighted part. */
export function headlineOf(s: { name: string; round: string | null; amount: string | null }): {
	lead: string;
	marked: string;
} {
	const round = s.round ? roundPhrase(s.round) : null;
	if (s.amount && round) return { lead: `${s.name} raises`, marked: `${s.amount} ${round}` };
	if (s.amount) return { lead: `${s.name} raises`, marked: s.amount };
	if (round) return { lead: `${s.name} raises a`, marked: round };
	return { lead: `${s.name} raises`, marked: 'new funding' };
}

/** Reasons in plain words for the screen: what fits, what is unknown, what does not. */
export function reasonsOf(reasons: readonly ScoreReason[]) {
	const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
	return {
		fits: reasons.filter((r) => r.fits === true).map((r) => r.text),
		unknown: reasons
			.filter((r) => r.fits === null)
			.map((r) => lower(r.text.replace(/^Unknown:\s*/, ''))),
		misses: reasons.filter((r) => r.fits === false).map((r) => r.text)
	};
}
