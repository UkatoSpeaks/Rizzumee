import { describe, expect, it } from 'vitest';
import { usefulPointProblems, usefulSchema } from '#lib/server/ai/schemas.js';
import { cleanLinkedin } from './steps';

const skills =
	'FastAPI and PostgreSQL backends, LangGraph agent workflows, RAG pipelines with ChromaDB. Kavach: scam detector.';
const ctx = {
	company: 'Acme',
	facts: [
		{ text: 'Acme reads scanned insurance claims.', quote: 'Acme reads scanned insurance claims.' }
	],
	skills,
	factIds: [7]
};
const good =
	'Your claims flow reads scanned forms, and I have built RAG pipelines with ChromaDB that could check each claim against policy text.';

describe('useful point output validation', () => {
	it('accepts one honest sentence resting on an offered fact and a real skill', () => {
		const r = usefulSchema(ctx).safeParse({
			point: good,
			factId: 7,
			skill: 'RAG pipelines with ChromaDB',
			reason: 'Both read documents'
		});
		expect(r.success).toBe(true);
	});

	it('accepts "nothing fits" with its reason', () => {
		const r = usefulSchema(ctx).safeParse({
			point: null,
			factId: null,
			skill: null,
			reason: 'They build drones; the summary has no hardware work.'
		});
		expect(r.success).toBe(true);
	});

	it('rejects a skill that is not in the summary, an unknown fact, or invented tools', () => {
		const r = usefulSchema(ctx).safeParse({
			point: 'Your claims flow needs Kubernetes, and I have run Kubernetes clusters at scale.',
			factId: 99,
			skill: 'Kubernetes',
			reason: ''
		});
		expect(r.success).toBe(false);
		const messages = r.success ? [] : r.error.issues.map((i) => i.message).join(' ');
		expect(messages).toMatch(/one offered fact/);
		expect(messages).toMatch(/not in the skills summary/);
		expect(messages).toMatch(/Kubernetes, which is not in the facts/);
	});

	it('rejects banned words, dashes, two sentences and long sentences', () => {
		const skill = 'FastAPI and PostgreSQL backends';
		expect(
			usefulPointProblems(`I am passionate about FastAPI and PostgreSQL backends.`, skill, ctx)
		).toContain('uses "passionate"');
		expect(
			usefulPointProblems('FastAPI and PostgreSQL backends \u2014 for you.', skill, ctx)
		).toContain('uses a dash');
		expect(
			usefulPointProblems('I build FastAPI and PostgreSQL backends. I can help.', skill, ctx)
		).toContain('must be one sentence');
		const long = `I build FastAPI and PostgreSQL backends ${'and more '.repeat(15)}for you.`;
		expect(usefulPointProblems(long, skill, ctx).some((p) => p.startsWith('is '))).toBe(true);
	});
});

describe('pasted LinkedIn links', () => {
	it('keeps only linkedin.com company and profile pages, in a clean form', () => {
		expect(cleanLinkedin('https://in.linkedin.com/company/acme-ai/?trk=x', 'company')).toBe(
			'https://www.linkedin.com/company/acme-ai'
		);
		expect(cleanLinkedin(' https://www.linkedin.com/in/riya-sen ', 'in')).toBe(
			'https://www.linkedin.com/in/riya-sen'
		);
	});

	it('refuses other sites, the wrong kind of page and plain http', () => {
		expect(() => cleanLinkedin('https://evil.example/company/acme', 'company')).toThrow(
			/linkedin\.com\/company/
		);
		expect(() => cleanLinkedin('https://www.linkedin.com/in/riya', 'company')).toThrow();
		expect(() => cleanLinkedin('http://www.linkedin.com/in/riya', 'in')).toThrow();
		expect(() => cleanLinkedin('https://www.linkedin.com.evil.example/in/riya', 'in')).toThrow();
	});
});
