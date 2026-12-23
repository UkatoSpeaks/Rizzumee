import { describe, expect, it } from 'vitest';
import { calculateScore, type ScoreInput } from './score';
import { canMove, followUpDue } from '#lib/server/mail/status.js';
import { GMAIL_URL_SAFE_MAX, gmailComposeUrl } from '#lib/gmail.js';
import { kolkataDayStart, sendsLeftFrom } from '#lib/server/mail/limit.js';
import { resumeProblem, safeFileName } from '#lib/server/resume.js';
import { variables } from '../../../env';
import { composeBody, fill, splitBody, templateProblems, DEFAULT_BODY } from '#lib/template.js';

const now = new Date('2026-12-20T00:00:00Z');
const base: ScoreInput = {
	isAiProduct: null,
	isB2bSaas: null,
	teamSize: null,
	hiring: null,
	remote: null,
	round: null,
	fundedAt: null
};

describe('score', () => {
	it('gives 100 when every rule fits', () => {
		const { score, reasons } = calculateScore(
			{
				...base,
				isAiProduct: true,
				teamSize: 9,
				hiring: true,
				round: 'Seed',
				fundedAt: new Date('2026-12-08T00:00:00Z')
			},
			now
		);
		expect(score).toBe(100);
		expect(reasons.every((r) => r.fits === true)).toBe(true);
		expect(reasons.map((r) => r.text)).toContain('Funded 12 days ago');
	});

	it('scores missing information as unknown with half points, not as a miss', () => {
		const { score, reasons } = calculateScore(base, now);
		expect(score).toBe(50);
		expect(reasons.every((r) => r.fits === null)).toBe(true);
		expect(reasons[0].text).toMatch(/^Unknown:/);
	});

	it('marks clear misses', () => {
		const { score, reasons } = calculateScore(
			{
				...base,
				isAiProduct: false,
				isB2bSaas: false,
				teamSize: 400,
				hiring: false,
				remote: false,
				round: 'Series B or later',
				fundedAt: new Date('2026-08-01T00:00:00Z')
			},
			now
		);
		expect(score).toBe(0);
		expect(reasons.every((r) => r.fits === false)).toBe(true);
	});

	it('treats a future funding date as unknown', () => {
		const { reasons } = calculateScore(
			{ ...base, fundedAt: new Date('2027-03-01T00:00:00Z') },
			now
		);
		expect(reasons[3]).toEqual({ text: 'Unknown: funding date', fits: null });
	});
});

describe('email status changes', () => {
	it('goes draft -> sent only when the user says so, and Reject can be undone', () => {
		expect(canMove('draft', 'sent')).toBe(true);
		expect(canMove('draft', 'rejected')).toBe(true);
		expect(canMove('rejected', 'draft')).toBe(true);
		expect(canMove('rejected', 'sent')).toBe(false);
		expect(canMove('sent', 'draft')).toBe(false);
	});

	it('lets cards move by hand between the Track replies columns only', () => {
		expect(canMove('sent', 'replied')).toBe(true);
		expect(canMove('replied', 'interview')).toBe(true);
		expect(canMove('interview', 'closed')).toBe(true);
		expect(canMove('bounced', 'sent')).toBe(true);
		expect(canMove('replied', 'draft')).toBe(false);
		expect(canMove('sent', 'sent')).toBe(false);
	});

	it('offers one follow-up after 5 days, and none after a reply or bounce', () => {
		const sentAt = new Date('2026-12-15T00:00:00Z');
		const e = { status: 'sent' as const, type: 'first' as const, sentAt };
		expect(followUpDue(e, false, new Date('2026-12-19T23:00:00Z'))).toBe(false);
		expect(followUpDue(e, false, now)).toBe(true);
		expect(followUpDue(e, true, now)).toBe(false);
		expect(followUpDue({ ...e, status: 'replied' }, false, now)).toBe(false);
		expect(followUpDue({ ...e, status: 'bounced' }, false, now)).toBe(false);
		expect(followUpDue({ ...e, type: 'follow_up' }, false, now)).toBe(false);
	});
});

describe('Gmail compose link', () => {
	it('fills To, Subject and body, encoding every special character', () => {
		const body = 'Hi Asha,\n\nR&D at 50% + "AI" #1? Café = ok/yes\n\nThanks';
		const url = gmailComposeUrl({ to: 'asha+jobs@acme.ai', subject: 'Intern & you? #1', body });
		expect(url.startsWith('https://mail.google.com/mail/?view=cm&fs=1&to=')).toBe(true);
		const q = new URL(url).searchParams;
		expect(q.get('to')).toBe('asha+jobs@acme.ai');
		expect(q.get('su')).toBe('Intern & you? #1');
		expect(q.get('body')).toBe(body);
		// Spaces are %20, never "+", so Gmail cannot show a plus sign for a space.
		expect(url).not.toMatch(/\+(?!jobs)/);
		expect(url).toContain('%0A%0A');
	});

	it('keeps links, dashes and blank lines intact, and flags a link too long to trust', () => {
		const body =
			'Kavach – https://example.app/x?a=1&b=2#top\n- one\n\nApr–Aug 2026, ₹ and “quotes”\n';
		const url = gmailComposeUrl({ to: 'a@b.ai', subject: 'AI Intern – Asha | RAG', body });
		expect(new URL(url).searchParams.get('body')).toBe(body);
		expect(url.length).toBeLessThan(GMAIL_URL_SAFE_MAX);
		const long = gmailComposeUrl({ to: 'a@b.ai', subject: 's', body: body.repeat(40) });
		expect(long.length).toBeGreaterThan(GMAIL_URL_SAFE_MAX);
	});
});

describe('daily limit', () => {
	it('starts the day at midnight Asia/Kolkata', () => {
		// 00:30 IST on the 22nd is 19:00 UTC on the 21st.
		expect(kolkataDayStart(new Date('2026-12-21T19:00:00Z')).toISOString()).toBe(
			'2026-12-21T18:30:00.000Z'
		);
		expect(kolkataDayStart(new Date('2026-12-21T18:00:00Z')).toISOString()).toBe(
			'2026-12-20T18:30:00.000Z'
		);
	});

	it('never goes below zero', () => {
		expect(sendsLeftFrom(10, 3)).toBe(7);
		expect(sendsLeftFrom(10, 12)).toBe(0);
	});
});

describe('template', () => {
	it('fills placeholders and keeps everything else exactly', () => {
		const body = 'Hi {first_name},\n\n{opening}\n\nAt {company}?\n';
		const parts = splitBody(fill(body, { firstName: 'Asha', company: 'Acme' }));
		expect(composeBody(parts, 'Two lines.')).toBe('Hi Asha,\n\nTwo lines.\n\nAt Acme?\n');
	});

	it('fills every {first_name}, {company} and {opening}, even with $ in the values', () => {
		const tpl = 'Hi {first_name},\n\n{opening}\n\njoin {company}. At {company}, for {company}.';
		const out = fill(tpl, { firstName: 'Anupam', company: 'A$&B $$', opening: 'Raised $1M.' });
		expect(out).toBe('Hi Anupam,\n\nRaised $1M.\n\njoin A$&B $$. At A$&B $$, for A$&B $$.');
		expect(out).not.toMatch(/\{[a-z_]+\}/);
	});

	it('puts the opening first when the template has no greeting', () => {
		expect(composeBody(splitBody('{opening}\nBye'), 'Hello.')).toBe('Hello.\nBye');
	});

	it('flags a missing {opening} and unknown placeholders', () => {
		expect(templateProblems('Hi', DEFAULT_BODY)).toEqual([]);
		expect(templateProblems('', 'no opening {name}')).toHaveLength(3);
	});
});

describe('resume upload', () => {
	it('accepts only real PDFs', () => {
		expect(resumeProblem(new TextEncoder().encode('%PDF-1.7 ...'))).toBeNull();
		expect(resumeProblem(new TextEncoder().encode('<html>'))).toMatch(/not a PDF/);
		expect(resumeProblem(new Uint8Array())).toMatch(/Choose/);
	});

	it('keeps file names harmless', () => {
		expect(safeFileName('../../etc/My CV.pdf')).toBe('My CV.pdf');
		expect(safeFileName('resume')).toBe('resume.pdf');
	});
});

describe('auto discovery switch', () => {
	const auto = async (value: string | undefined) => {
		const r = await variables.AUTO_DISCOVER.schema['~standard'].validate(value);
		return 'value' in r ? r.value : 'invalid';
	};
	it('is on unless AUTO_DISCOVER is exactly "false" (browser tests turn it off)', async () => {
		expect(await auto(undefined)).toBe(true);
		expect(await auto('true')).toBe(true);
		expect(await auto(' FALSE ')).toBe(false);
	});
});
