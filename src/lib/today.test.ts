import { describe, expect, it } from 'vitest';
import {
	isTypingTarget,
	keyToAction,
	nextUndecided,
	SCENES,
	sceneFor,
	sendsLeft,
	stepThrough,
	tally
} from './today.js';
import { daysAgo, formatAmount } from './format.js';

const key = (
	k: string,
	target: object | null = null,
	mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey', boolean>> = {}
) => ({
	key: k,
	metaKey: false,
	ctrlKey: false,
	altKey: false,
	target: target as EventTarget | null,
	...mods
});

describe('nextUndecided', () => {
	const order = ['a', 'b', 'c', 'd'];

	it('moves to the next undecided after the current one', () => {
		const decided = new Set(['a', 'b']);
		expect(nextUndecided(order, (id) => decided.has(id), 'b')).toBe('c');
	});

	it('wraps to earlier undecided ones', () => {
		const decided = new Set(['c', 'd']);
		expect(nextUndecided(order, (id) => decided.has(id), 'd')).toBe('a');
	});

	it('returns null when everything is decided', () => {
		expect(nextUndecided(order, () => true, 'a')).toBeNull();
	});
});

describe('stepThrough', () => {
	it('stops at both ends', () => {
		expect(stepThrough(['a', 'b'], 'b', 1)).toBe('b');
		expect(stepThrough(['a', 'b'], 'a', -1)).toBe('a');
		expect(stepThrough(['a', 'b'], 'a', 1)).toBe('b');
	});

	it('falls back to the first item when the current one is gone', () => {
		expect(stepThrough(['a', 'b'], 'x', 1)).toBe('a');
		expect(stepThrough([], 'a', 1)).toBeNull();
	});
});

describe('keyboard shortcuts', () => {
	it('maps K, S, U and the arrows, in either case', () => {
		expect(keyToAction(key('k'))).toBe('keep');
		expect(keyToAction(key('K'))).toBe('keep');
		expect(keyToAction(key('s'))).toBe('skip');
		expect(keyToAction(key('u'))).toBe('undo');
		expect(keyToAction(key('ArrowDown'))).toBe('next');
		expect(keyToAction(key('ArrowUp'))).toBe('prev');
		expect(keyToAction(key('x'))).toBeNull();
	});

	it('never fires while typing in a field', () => {
		for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT', 'input']) {
			expect(isTypingTarget({ tagName } as unknown as EventTarget)).toBe(true);
			expect(keyToAction(key('k', { tagName }))).toBeNull();
		}
		expect(keyToAction(key('k', { tagName: 'DIV', isContentEditable: true }))).toBeNull();
		expect(keyToAction(key('k', { tagName: 'BUTTON' }))).toBe('keep');
	});

	it('never fires with modifier keys or an open dialog', () => {
		expect(keyToAction(key('k', null, { metaKey: true }))).toBeNull();
		expect(keyToAction(key('s', null, { ctrlKey: true }))).toBeNull();
		expect(keyToAction(key('u', null, { altKey: true }))).toBeNull();
		expect(keyToAction(key('k'), true)).toBeNull();
	});
});

describe('counts', () => {
	it('tallies kept and skipped', () => {
		expect(tally({ a: 'kept', b: 'skipped', c: 'kept' })).toEqual({ kept: 2, skipped: 1 });
		expect(tally({})).toEqual({ kept: 0, skipped: 0 });
	});

	it('counts only sends from the current Asia/Kolkata day', () => {
		// 10:00 IST on 22 Dec is 04:30 UTC.
		const now = new Date('2026-12-22T04:30:00Z');
		const sent = [
			'2026-12-22T01:00:00Z', // 06:30 IST, today
			'2026-12-21T19:00:00Z', // 00:30 IST on the 22nd, today
			'2026-12-21T18:00:00Z' // 23:30 IST on the 21st, yesterday
		];
		expect(sendsLeft(10, sent, now)).toBe(8);
	});

	it('never goes below zero', () => {
		const now = new Date('2026-12-22T04:30:00Z');
		expect(sendsLeft(1, ['2026-12-22T01:00:00Z', '2026-12-22T02:00:00Z'], now)).toBe(0);
	});
});

describe('format', () => {
	it('shows amounts and missing amounts', () => {
		expect(formatAmount(3_200_000)).toBe('$3.2M');
		expect(formatAmount(11_000_000)).toBe('$11M');
		expect(formatAmount(750_000)).toBe('$750K');
		expect(formatAmount(null)).toBe('Not disclosed');
	});

	it('says how long ago', () => {
		const now = new Date('2026-12-22T00:00:00Z');
		expect(daysAgo('2026-12-21T00:00:00Z', now)).toBe('1 day ago');
		expect(daysAgo('2026-12-10T00:00:00Z', now)).toBe('12 days ago');
	});
});

describe('sceneFor', () => {
	it('gives the same startup the same scene every time', () => {
		expect(sceneFor('lumen-ledger')).toBe(sceneFor('lumen-ledger'));
	});

	it('only returns known scenes and uses more than one', () => {
		const seen = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map(sceneFor));
		for (const s of seen) expect(SCENES).toContain(s);
		expect(seen.size).toBeGreaterThan(1);
	});
});
