import { describe, expect, it } from 'vitest';
import {
	bestPerson,
	bySending,
	currentStep,
	linkedinCompanySearch,
	openStep,
	rolesFor,
	suggestRoles,
	weakMatch,
	websiteSearch
} from './steps';
import { fill } from './template';

describe('startup page steps', () => {
	const base = { domain: 'acme.ai', chosenContactId: 3, pitchRole: 'AI Engineer Intern' };

	it('opens the first step not done, and stays on step 4 once reached', () => {
		expect(currentStep({ ...base, domain: null })).toBe('website');
		// Missing data later on never skips ahead of the website.
		expect(currentStep({ domain: null, chosenContactId: null, pitchRole: null })).toBe('website');
		expect(currentStep({ ...base, chosenContactId: null })).toBe('person');
		expect(currentStep({ ...base, pitchRole: null })).toBe('role');
		expect(currentStep({ ...base, pitchRole: '' })).toBe('role');
		expect(currentStep(base)).toBe('email');
	});

	it('reopens a finished step on request, but never one that is not reachable yet', () => {
		expect(openStep('website', 'role')).toBe('website');
		expect(openStep('email', 'person')).toBe('person');
		expect(openStep(null, 'role')).toBe('role');
	});
});

describe('your startups', () => {
	it('puts the startups closest to sending first', () => {
		const s = (name: string, status: string, domain: string | null, chosen: number | null) => ({
			name,
			status,
			domain,
			chosenContactId: chosen,
			pitchRole: chosen ? 'AI Engineer Intern' : null
		});
		const sorted = bySending([
			s('NoSite', 'kept', null, null),
			s('NoPerson', 'kept', 'a.ai', null),
			s('Drafted', 'drafted', 'b.ai', 1),
			s('Ready', 'kept', 'c.ai', 1),
			s('NeedsFact', 'needs_fact', 'd.ai', 1)
		]);
		expect(sorted.map((x) => x.name)).toEqual([
			'Drafted',
			'NeedsFact',
			'Ready',
			'NoPerson',
			'NoSite'
		]);
	});
});

describe('best person to write to', () => {
	const p = (id: number, role: string, isFounder: boolean) => ({ id, role, isFounder });

	it('prefers a technical founder, then any founder, then an engineering lead', () => {
		expect(
			bestPerson([p(1, 'Co-founder and CEO', true), p(2, 'Co-founder and CTO', true)])
		).toEqual({ id: 2, why: 'Technical founder: hires the engineers' });
		expect(bestPerson([p(1, 'Designer', false), p(2, 'Founder', true)])?.id).toBe(2);
		expect(bestPerson([p(1, 'Designer', false), p(2, 'Head of Engineering', false)])?.id).toBe(2);
		expect(bestPerson([p(4, '', false)])).toEqual({ id: 4, why: 'Named first on their site' });
		expect(bestPerson([])).toBeNull();
	});
});

describe('role suggestions', () => {
	it('always offers AI Engineer Intern first, and at most 2 others from the allowed list', () => {
		const text =
			'An API and data pipelines for payments, a web dashboard, and AI agents that file claims.';
		const roles = rolesFor(text);
		expect(roles[0]).toBe('AI Engineer Intern');
		expect(roles).toHaveLength(3);
		expect(roles.slice(1)).toEqual(['Backend Engineer Intern', 'Full-Stack Engineer Intern']);
	});

	it('suggests nothing when nothing fits', () => {
		expect(suggestRoles('Lab-grown diamond jewellery, sold in stores.')).toEqual([]);
		expect(rolesFor('')).toEqual(['AI Engineer Intern']);
	});
});

describe('weak match', () => {
	it('warns when the company does not sound like tech', () => {
		expect(
			weakMatch({ description: 'Jewelbox sells lab-grown diamond jewellery', reasons: [] })
		).toBe('This may not suit you: Jewelbox sells lab-grown diamond jewellery.');
		expect(
			weakMatch({
				description: '',
				reasons: [{ text: 'Not an AI or SaaS product', fits: false }]
			})
		).toMatch(/does not look like a tech or AI company/);
	});

	it('stays quiet for tech companies and when nothing is known', () => {
		expect(
			weakMatch({
				description: 'Jewellery shop',
				reasons: [{ text: 'AI is part of the product', fits: true }]
			})
		).toBeNull();
		expect(
			weakMatch({ description: 'Energy meters and dashboards for factories.', reasons: [] })
		).toBeNull();
		expect(weakMatch({ description: 'A fintech app for kirana stores.', reasons: [] })).toBeNull();
		expect(weakMatch({ description: '', reasons: [] })).toBeNull();
	});
});

describe('search links', () => {
	it('searches Google for the name plus what they do, with special characters encoded', () => {
		expect(websiteSearch('Jewelbox', 'Jewelbox sells lab-grown diamond jewellery.')).toBe(
			'https://www.google.com/search?q=Jewelbox%20sells%20lab-grown%20diamond%20jewellery'
		);
		expect(websiteSearch('A&B (Labs)', '')).toBe('https://www.google.com/search?q=A%26B%20(Labs)');
	});

	it('opens LinkedIn company search with the name filled in', () => {
		expect(linkedinCompanySearch(' Tiny Lantern & Co ')).toBe(
			'https://www.linkedin.com/search/results/companies/?keywords=Tiny%20Lantern%20%26%20Co'
		);
	});
});

describe('template {role} and {useful_point}', () => {
	const tpl =
		"{role} for {company}\nI'd like to join {company} as: {role}.\n\nHow I can be useful to {company}:\n- {useful_point}\n- I evaluate my models.";

	it('fills both, and leaves the default role when none was chosen', () => {
		const out = fill(tpl, {
			firstName: 'Riya',
			company: 'Acme',
			role: 'Backend Engineer Intern',
			usefulPoint: 'Your API costs $5; I built $& caching.'
		});
		expect(out).toContain('Backend Engineer Intern for Acme');
		expect(out).toContain('join Acme as: Backend Engineer Intern.');
		expect(out).toContain('- Your API costs $5; I built $& caching.\n- I evaluate');
		expect(fill('{role}', { firstName: 'R', company: 'A' })).toBe('AI Engineer Intern');
	});

	it('removes the whole {useful_point} line when it is empty', () => {
		const out = fill(tpl, { firstName: 'Riya', company: 'Acme', usefulPoint: '  ' });
		expect(out).not.toContain('{useful_point}');
		expect(out).toContain('How I can be useful to Acme:\n- I evaluate my models.');
		expect(fill('a\n- {useful_point}', { firstName: '', company: '' })).toBe('a\n');
	});
});
