import { describe, expect, it } from 'vitest';
import { drafts, settings } from '#lib/sample-data/index.js';
import {
	approveBlock,
	highlightSegments,
	needsTick,
	openingEdited,
	restoreOpening,
	rewriteOpening,
	startWorking
} from './review.js';

const verified = drafts.find((d) => d.contact.verified)!;
const unverified = drafts.find((d) => !d.contact.verified)!;

describe('approveBlock', () => {
	it('allows a verified draft with sends left', () => {
		expect(approveBlock(startWorking(verified, 'body'), verified, 5, 10)).toBeNull();
	});

	it('blocks at the daily limit and says why', () => {
		const reason = approveBlock(startWorking(verified, 'body'), verified, 0, 10);
		expect(reason).toMatch(/Daily limit reached: 10 of 10/);
	});

	it('needs the tick for an unverified address, then allows it', () => {
		const w = startWorking(unverified, 'body');
		expect(needsTick(w, unverified)).toBe(true);
		expect(approveBlock(w, unverified, 5, 10)).toMatch(/not verified/);
		expect(approveBlock({ ...w, unverifiedOk: true }, unverified, 5, 10)).toBeNull();
	});

	it('treats a hand-typed address as unverified', () => {
		const w = { ...startWorking(verified, 'body'), to: 'someone.else@example.com' };
		expect(needsTick(w, verified)).toBe(true);
		expect(approveBlock(w, verified, 5, 10)).toMatch(/not verified/);
	});

	it('rejects a bad address and an empty subject', () => {
		const w = startWorking(verified, 'body');
		expect(approveBlock({ ...w, to: 'not-an-email' }, verified, 5, 10)).toMatch(/valid email/);
		expect(approveBlock({ ...w, subject: '  ' }, verified, 5, 10)).toMatch(/subject/);
	});
});

describe('working copy', () => {
	it('body edits never change the saved template', () => {
		const before = settings.template;
		const w = startWorking(verified, settings.template);
		const edited = { ...w, body: w.body + '\nP.S. edited here' };
		expect(edited.body).not.toBe(settings.template);
		expect(settings.template).toBe(before);
		expect(startWorking(verified, settings.template).body).toBe(before);
	});

	it('knows a hand-edited opening, rewrites, and restores the old one', () => {
		const w = startWorking(verified, 'body');
		expect(openingEdited(w)).toBe(false);
		const mine = { ...w, opening: 'My own words.' };
		expect(openingEdited(mine)).toBe(true);

		const rewritten = rewriteOpening(mine, verified);
		expect(rewritten.opening).toBe(verified.rewrites[0]);
		expect(openingEdited(rewritten)).toBe(false);
		expect(restoreOpening(rewritten).opening).toBe('My own words.');
	});
});

describe('highlightSegments', () => {
	it('marks the words each fact supports and keeps the text whole', () => {
		const segs = highlightSegments(verified.opening, verified.facts);
		expect(segs.map((s) => s.text).join('')).toBe(verified.opening);
		const marked = segs.filter((s) => s.fact !== null);
		expect(marked).toHaveLength(1);
		expect(marked[0].text).toBe(verified.facts[0].quote);
	});

	it('drops a highlight when the quoted words are edited away', () => {
		const segs = highlightSegments('Hello there.', verified.facts);
		expect(segs).toEqual([{ text: 'Hello there.', fact: null }]);
	});
});
