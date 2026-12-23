// The startup page walks the user through 4 steps. Pure logic, shared with Pick startups' "Next:" links.
import type { Person, ScoreReason } from '#lib/types/index.js';
import { DEFAULT_ROLE } from '#lib/template.js';

export type StepId = 'website' | 'person' | 'role' | 'email';

export const STEPS: { id: StepId; label: string; next: string }[] = [
	{ id: 'website', label: 'Find their website', next: 'Next: add website' },
	{ id: 'person', label: 'Choose who to write to', next: 'Next: choose a person' },
	{ id: 'role', label: 'Choose your role', next: 'Next: choose your role' },
	{ id: 'email', label: 'Get their email', next: 'Next: get their email' }
];

export const isStep = (v: string | null): v is StepId => STEPS.some((s) => s.id === v);

/** The first step not yet done. Step 4 stays open once reached: it holds "Read your email". */
export function currentStep(s: {
	domain: string | null;
	chosenContactId: number | null;
	pitchRole: string | null;
}): StepId {
	if (!s.domain) return 'website';
	if (s.chosenContactId === null) return 'person';
	if (!s.pitchRole) return 'role';
	return 'email';
}

/** A saved startup's next step on Pick startups: drafting adds "check" and "fact" after step 4. */
export type SavedStep = StepId | 'fact' | 'check';

export const SAVED_STEP_LABEL: Record<SavedStep, string> = {
	check: 'Check email',
	fact: 'Add a fact',
	email: 'Get email',
	role: 'Choose role',
	person: 'Choose person',
	website: 'Add website'
};
// Closest to sending first: the label order above.
const SAVED_ORDER = Object.keys(SAVED_STEP_LABEL) as SavedStep[];

export function savedStep(s: Parameters<typeof currentStep>[0] & { status: string }): SavedStep {
	if (s.status === 'drafted') return 'check';
	if (s.status === 'needs_fact') return 'fact';
	return currentStep(s);
}

/** Your startups, closest to sending first; the list's own order breaks ties (sort is stable). */
export const bySending = <T extends Parameters<typeof savedStep>[0]>(list: T[]): T[] =>
	[...list].sort((a, b) => SAVED_ORDER.indexOf(savedStep(a)) - SAVED_ORDER.indexOf(savedStep(b)));

/** A step the user asked for (`?step=` or "Change") opens only once the steps before it are done. */
export function openStep(asked: StepId | null, current: StepId): StepId {
	if (!asked) return current;
	const at = (id: StepId) => STEPS.findIndex((s) => s.id === id);
	return at(asked) <= at(current) ? asked : current;
}

const TECH_ROLE = /\b(cto|chief technology|technical|tech|engineering|engineer)\b/i;

/** Who to write to first, with the reason in a few words. Founders hire the first interns. */
export function bestPerson(
	people: readonly Pick<Person, 'id' | 'role' | 'isFounder'>[]
): { id: number; why: string } | null {
	const techFounder = people.find((p) => p.isFounder && TECH_ROLE.test(p.role));
	if (techFounder) return { id: techFounder.id, why: 'Technical founder: hires the engineers' };
	const founder = people.find((p) => p.isFounder);
	if (founder) return { id: founder.id, why: 'Founder: small teams hire through founders' };
	const lead = people.find((p) => TECH_ROLE.test(p.role));
	if (lead) return { id: lead.id, why: 'Leads engineering' };
	const first = people[0];
	return first ? { id: first.id, why: 'Named first on their site' } : null;
}

export const OTHER_ROLES = [
	'AI Agents Intern',
	'Backend Engineer Intern',
	'Full-Stack Engineer Intern'
] as const;

const ROLE_SIGNS: Record<(typeof OTHER_ROLES)[number], RegExp> = {
	'AI Agents Intern': /\bagents?\b|agentic|autonomous|copilot|\bllms?\b|workflow automation/gi,
	'Backend Engineer Intern':
		/\bapis?\b|infrastructure|backend|data pipelines?|payments?|cloud|database|real-time|integrations?/gi,
	'Full-Stack Engineer Intern':
		/\bapps?\b|dashboards?|\bweb\b|saas|marketplace|e-?commerce|platform|portal|mobile/gi
};

/** At most 2 roles beside AI Engineer Intern, from what the company says it does. */
export function suggestRoles(text: string): string[] {
	return OTHER_ROLES.map((role) => ({ role, hits: text.match(ROLE_SIGNS[role])?.length ?? 0 }))
		.filter((r) => r.hits > 0)
		.sort((a, b) => b.hits - a.hits)
		.slice(0, 2)
		.map((r) => r.role);
}

export const rolesFor = (text: string) => [DEFAULT_ROLE, ...suggestRoles(text)];

const TECH_WORDS =
	/\b(ai|a\.i\.|ml|llms?|software|saas|apis?|apps?|platform|data|cloud|tech|technology|automation|automates?|analytics|machine learning|models?|algorithms?|developers?|robots?|robotics|iot|dashboards?|sensors?|hardware|devices?|agents?|b2b|fintech|healthtech|edtech|deeptech|insurtech|engine)\b|[a-z]tech\b/i;

/**
 * A warning when the company does not look like a tech or AI company: its product signals say
 * neither AI nor SaaS (or are unknown), and nothing in what it does sounds like software.
 */
export function weakMatch(s: {
	description: string;
	reasons: readonly ScoreReason[];
}): string | null {
	const knownTech = s.reasons.some(
		(r) => r.fits === true && /\bAI\b|SaaS/.test(r.text) && !/^Unknown/.test(r.text)
	);
	if (knownTech) return null;
	const said = s.description.trim();
	const notTech = s.reasons.some((r) => r.fits === false && /AI or SaaS/.test(r.text));
	if (said && TECH_WORDS.test(said)) return null;
	if (said) return `This may not suit you: ${said.replace(/\.?$/, '.')}`;
	return notTech ? 'This may not suit you: it does not look like a tech or AI company.' : null;
}

/** LinkedIn's own company search, opened by the user. Rizzume never reads LinkedIn. */
export const linkedinCompanySearch = (company: string) =>
	`https://www.linkedin.com/search/results/companies/?keywords=${encodeURIComponent(company.trim())}`;

/** Google search for a missing website: the name plus what they do, so a common name finds them. */
export function websiteSearch(name: string, description: string): string {
	const what = description
		.replace(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i'), '')
		.split(/\s+/)
		.slice(0, 8)
		.join(' ')
		.replace(/[.,;:]+$/, '');
	return `https://www.google.com/search?q=${encodeURIComponent(`${name} ${what}`.trim())}`;
}
