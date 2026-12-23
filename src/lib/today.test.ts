import { describe, expect, it } from 'vitest';
import {
	isTypingTarget,
	keyToAction,
	nextUndecided,
	headlineOf,
	matchOf,
	reasonsOf,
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

describe('matchOf', () => {
	const r = (fits: boolean | null) => ({ text: 'x', fits });

	it('never lets unknowns raise the match', () => {
		expect(matchOf([r(true), r(true), r(null), r(null), r(null)])).toBe('maybe');
		expect(matchOf([r(null), r(null), r(null), r(null), r(null)])).toBe('maybe');
	});

	it('needs three fits and no miss for a good match', () => {
		expect(matchOf([r(true), r(true), r(true), r(null), r(null)])).toBe('good');
		expect(matchOf([r(true), r(true), r(true), r(true), r(false)])).toBe('maybe');
	});

	it('says not your area on two misses, or more misses than fits', () => {
		expect(matchOf([r(true), r(true), r(true), r(false), r(false)])).toBe('not');
		expect(matchOf([r(false), r(null), r(null)])).toBe('not');
	});
});

describe('headlineOf', () => {
	it('reads like news and highlights amount and round', () => {
		expect(headlineOf({ name: 'Jewelbox', round: 'Series A', amount: '$3.9M' })).toEqual({
			lead: 'Jewelbox raises',
			marked: '$3.9M Series A'
		});
		expect(headlineOf({ name: 'Zoomedo', round: 'Pre-seed', amount: '$350K' }).marked).toBe(
			'$350K pre-seed round'
		);
	});

	it('leaves a missing amount out', () => {
		expect(headlineOf({ name: 'InCore', round: 'Series A', amount: null })).toEqual({
			lead: 'InCore raises a',
			marked: 'Series A'
		});
		expect(headlineOf({ name: 'Mystery', round: null, amount: null }).marked).toBe('new funding');
	});
});

describe('reasonsOf', () => {
	it('turns unknown rows into plain words', () => {
		const out = reasonsOf([
			{ text: 'Unknown: whether it is an AI or SaaS product', fits: null },
			{ text: 'Unknown: team size', fits: null },
			{ text: 'Series A round', fits: true }
		]);
		expect(out.unknown).toEqual(['whether it is an AI or SaaS product', 'team size']);
		expect(out.fits).toEqual(['Series A round']);
	});
});
