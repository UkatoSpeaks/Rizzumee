import { describe, expect, it } from 'vitest';
import { drafts } from '#lib/sample-data/index.js';
import { DEFAULT_BODY, DEFAULT_SUBJECT, followUpTemplate } from '#lib/template.js';
import {
	applyRewrite,
	factsWithQuotes,
	versionIndex,
	sendBlock,
	fullBody,
	highlightSegments,
	needsTick,
	openingEdited,
	renameWorking,
	restoreOpening,
	startWorking,
	switchWorking,
	templateFor,
	toAfterReveal,
	contactStep
} from './review.js';
import type { Draft } from '#lib/types/index.js';

const tpl = { subject: DEFAULT_SUBJECT, body: DEFAULT_BODY };
// Real (not sample) drafts, so the daily limit applies.
const verified: Draft = { ...drafts.find((d) => d.contact.verified)!, isSample: false };
const unverified = drafts.find((d) => !d.contact.verified)!;
const nameless: Draft = {
	...verified,
	contact: { ...verified.contact, name: '', email: '', verified: false }
};

describe('sendBlock', () => {
	it('allows a verified draft with sends left', () => {
		expect(sendBlock(startWorking(verified, tpl), verified, 5, 10)).toBeNull();
	});

	it('blocks at the daily limit and says why', () => {
		const reason = sendBlock(startWorking(verified, tpl), verified, 0, 10);
		expect(reason).toMatch(/Daily limit reached: 10 of 10/);
	});

	it('needs the tick for an unverified address, then allows it', () => {
		const w = startWorking(unverified, tpl);
		expect(needsTick(w, unverified)).toBe(true);
		expect(sendBlock(w, unverified, 5, 10)).toMatch(/not verified/);
		expect(sendBlock({ ...w, unverifiedOk: true }, unverified, 5, 10)).toBeNull();
	});

	it('treats a hand-typed address as unverified', () => {
		const w = { ...startWorking(verified, tpl), to: 'someone.else@example.com' };
		expect(needsTick(w, verified)).toBe(true);
		expect(sendBlock(w, verified, 5, 10)).toMatch(/not verified/);
	});

	it('asks for a name, then an address, when the site listed no one', () => {
		const w = startWorking(nameless, tpl);
		expect(sendBlock(w, nameless, 5, 10)).toMatch(/name/);
		const named = renameWorking(w, nameless, tpl, 'Asha Rao');
		expect(sendBlock(named, nameless, 5, 10)).toMatch(/valid email/);
		const typed = { ...named, to: 'asha@example.com' };
		expect(sendBlock(typed, nameless, 5, 10)).toMatch(/not verified/);
	});

	it('rejects a bad address and an empty subject', () => {
		const w = startWorking(verified, tpl);
		expect(sendBlock({ ...w, to: 'not-an-email' }, verified, 5, 10)).toMatch(/valid email/);
		expect(sendBlock({ ...w, subject: '  ' }, verified, 5, 10)).toMatch(/subject/);
	});
});

describe('second person and LinkedIn', () => {
	it('needs a tick before writing to a second person at the same company', () => {
		const second: Draft = { ...verified, othersContacted: ['Asha Rao'] };
		const w = startWorking(second, tpl);
		expect(sendBlock(w, second, 5, 10)).toMatch(/second person/);
		expect(sendBlock({ ...w, secondOk: true }, second, 5, 10)).toBeNull();
	});

	it('a LinkedIn note needs no address and stays under 300 characters', () => {
		const li: Draft = {
			...nameless,
			channel: 'linkedin',
			contact: { ...nameless.contact, name: 'Asha Rao' }
		};
		const t = templateFor(li, {
			subject: 's',
			body: DEFAULT_BODY,
			linkedin: 'Hi {first_name}, {opening} Chat?'
		});
		const w = startWorking(li, t);
		expect(needsTick(w, li)).toBe(false);
		expect(fullBody(w)).toBe(`Hi Asha, ${li.opening} Chat?`);
		expect(sendBlock(w, li, 0, 10)).toBeNull();
		expect(sendBlock({ ...w, opening: 'x'.repeat(300) }, li, 5, 10)).toMatch(/at most 300/);
	});

	it('a follow-up keeps the greeting and the user’s own sign-off only', () => {
		expect(followUpTemplate(DEFAULT_BODY)).toBe(
			'Hi {first_name},\n\n{opening}\n\nThanks for reading,\nYour name'
		);
	});
});

describe('working copy', () => {
	it('fills the template and keeps the saved body exactly around the opening', () => {
		const w = startWorking(verified, tpl);
		expect(w.greeting).toBe('Hi Rhea,');
		const expected = DEFAULT_BODY.replace('{first_name}', 'Rhea').replace(
			'{opening}',
			verified.opening
		);
		expect(fullBody(w)).toBe(expected);
	});

	it('body edits never change the saved template', () => {
		const before = tpl.body;
		const w = startWorking(verified, tpl);
		const edited = { ...w, rest: w.rest + '\nP.S. edited here' };
		expect(fullBody(edited)).toContain('P.S. edited here');
		expect(tpl.body).toBe(before);
		expect(fullBody(startWorking(verified, tpl))).not.toContain('P.S.');
	});

	it('a typed name refills the greeting, but not words the user changed', () => {
		const w = startWorking(nameless, tpl);
		expect(w.greeting).toBe('Hi ,');
		const named = renameWorking(w, nameless, tpl, 'Asha Rao');
		expect(named.greeting).toBe('Hi Asha,');
		const mine = renameWorking({ ...named, greeting: 'Hello Asha,' }, nameless, tpl, 'Asha R');
		expect(mine.greeting).toBe('Hello Asha,');
	});

	it('knows a hand-edited opening, rewrites, and restores the old one', () => {
		const w = startWorking(verified, tpl);
		expect(openingEdited(w)).toBe(false);
		const mine = { ...w, opening: 'My own words.' };
		expect(openingEdited(mine)).toBe(true);

		const rewritten = applyRewrite(mine, 'A fresh AI opening. Two sentences.');
		expect(rewritten.opening).toBe('A fresh AI opening. Two sentences.');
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

describe('opening versions', () => {
	const fact = {
		id: 1,
		text: 'Acme reads forms.',
		sourceUrl: 'https://acme.ai',
		sourceName: 'Home page'
	};
	const draft = {
		facts: [{ ...fact, quote: 'reads forms' }],
		versions: [
			{
				angle: 'forms',
				opening: 'Acme reads forms. Kavach reads messages.',
				factQuotes: { '1': 'reads forms' }
			},
			{
				angle: 'speed',
				opening: 'Forms pile up fast at Acme. Kavach is fast too.',
				factQuotes: { '1': 'Forms pile up' }
			}
		]
	};

	it('knows which version is in the email, and none once it is edited', () => {
		expect(versionIndex(draft, ' Forms pile up fast at Acme. Kavach is fast too.')).toBe(1);
		expect(versionIndex(draft, 'My own words.')).toBe(-1);
		expect(versionIndex({}, 'Anything.')).toBe(-1);
	});

	it('highlights the words of the version now in the email', () => {
		expect(factsWithQuotes(draft, draft.versions[1].opening)[0].quote).toBe('Forms pile up');
		expect(factsWithQuotes(draft, draft.versions[0].opening)[0].quote).toBe('reads forms');
		expect(factsWithQuotes(draft, 'My own words.')[0].quote).toBe('reads forms');
	});

	it('choosing a version over an edited opening keeps the edit for Restore', () => {
		const w = { ...startWorking(verified, tpl), opening: 'My own words.' };
		expect(openingEdited(w)).toBe(true);
		const next = applyRewrite(w, draft.versions[1].opening);
		expect(next.opening).toBe(draft.versions[1].opening);
		expect(restoreOpening(next).opening).toBe('My own words.');
	});
});

describe('role and useful point in the email', () => {
	const own = {
		subject: '{role} for {company}',
		body: "Hi {first_name},\n\n{opening}\n\nI'd like to join {company} as: {role}.\n\nHow I can be useful:\n- {useful_point}\n- I test on held-out data.\n\nBest,\nAnurag"
	};

	it('fills the chosen role and point, and keeps them when the name changes', () => {
		const d: Draft = {
			...verified,
			role: 'Backend Engineer Intern',
			usefulPoint: 'Your API needs X.'
		};
		const w = startWorking(d, own);
		expect(w.rest).toContain(`as: Backend Engineer Intern.`);
		expect(w.rest).toContain('- Your API needs X.\n- I test');
		const renamed = renameWorking(
			{ ...w, subject: `Backend Engineer Intern for ${d.company}` },
			d,
			own,
			'Maya Rao'
		);
		expect(renamed.subject).toBe(`Backend Engineer Intern for ${d.company}`);
		expect(renamed.rest).toContain('- Your API needs X.');
	});

	it('drops the bullet line when there is no point', () => {
		const w = startWorking({ ...verified, usefulPoint: '' }, own);
		expect(w.rest).toContain('How I can be useful:\n- I test on held-out data.');
		expect(fullBody(w)).not.toContain('{useful_point}');
	});
});

describe('Contact section', () => {
	it('fills an empty To with the revealed address, and asks before replacing a typed one', () => {
		expect(toAfterReveal('', 'rhea@brightfold.ai')).toBe('fill');
		expect(toAfterReveal('  ', 'rhea@brightfold.ai')).toBe('fill');
		expect(toAfterReveal('Rhea@Brightfold.ai ', 'rhea@brightfold.ai')).toBe('same');
		expect(toAfterReveal('my.guess@brightfold.ai', 'rhea@brightfold.ai')).toBe('ask');
	});

	it('switching person refills name, greeting and To, and clears the ticks', () => {
		const d = verified;
		const w = { ...startWorking(d, tpl), unverifiedOk: true, secondOk: true };
		const next = switchWorking(w, d, tpl, { name: 'Arjun Nair', email: null });
		expect(next.name).toBe('Arjun Nair');
		expect(next.greeting).toContain('Arjun');
		expect(next.to).toBe('');
		expect(next.unverifiedOk).toBe(false);
		expect(next.secondOk).toBe(false);
		// The AI opening is about the company, so it stays.
		expect(next.opening).toBe(w.opening);
		expect(switchWorking(w, d, tpl, { name: 'Arjun Nair', email: 'arjun@x.ai' }).to).toBe(
			'arjun@x.ai'
		);
	});

	it('switching keeps a greeting the user rewrote', () => {
		const w = { ...startWorking(verified, tpl), greeting: 'Dear team,' };
		expect(switchWorking(w, verified, tpl, { name: 'Arjun Nair', email: null }).greeting).toBe(
			'Dear team,'
		);
	});

	it('asks for the website first, then shows the reveal state of the person', () => {
		const withSite = { startup: { ...verified.startup, domain: 'brightfold.ai' } };
		const noSite = { startup: { ...verified.startup, domain: null } };
		const p = (
			revealStatus: 'hidden' | 'searching' | 'found' | 'not_found',
			email: string | null = null
		) => ({
			revealStatus,
			email
		});
		expect(contactStep(noSite, p('hidden'))).toBe('website');
		expect(contactStep(withSite, p('hidden'))).toBe('get');
		expect(contactStep(withSite, p('searching'))).toBe('searching');
		expect(contactStep(withSite, p('not_found'))).toBe('not_found');
		expect(contactStep(withSite, p('found', 'a@b.ai'))).toBe('found');
		expect(contactStep(withSite, null)).toBe('get');
	});

	it('an empty To needs no "not verified" tick yet, only an address', () => {
		const w = { ...startWorking(unverified, tpl), to: '' };
		expect(sendBlock(w, unverified, 5, 10)).toBe('Add a valid email address in To.');
	});
});
