// Pure logic behind the Today screen, kept free of Svelte so it is easy to test.
import type { Decision } from '#lib/types/index.js';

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

const kolkataDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

/** Daily limit minus everything sent (or logged in dry run) on the current Asia/Kolkata day. */
export function sendsLeft(limit: number, sentAts: readonly string[], now: Date): number {
	const today = kolkataDay.format(now);
	const used = sentAts.filter((at) => kolkataDay.format(new Date(at)) === today).length;
	return Math.max(0, limit - used);
}

export const SCENES = ['morning', 'dusk', 'mint', 'lilac', 'lemon'] as const;
export type Scene = (typeof SCENES)[number];

/** A stable scene per startup id, so its panel and list swatch always match. */
export function sceneFor(id: string): Scene {
	let h = 0;
	for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
	return SCENES[h % SCENES.length];
}
