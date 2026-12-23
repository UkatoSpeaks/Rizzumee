// The startup page's steps 2 and 3, and LinkedIn links the user pastes. LinkedIn is never read.
import { and, eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { contacts, facts, startups, type UsefulPointRow } from '#lib/server/db/schema.js';
import { getSettingsRow } from '#lib/server/db/queries.js';
import { AiError, writeUsefulPoint } from '#lib/server/ai/index.js';
import { openableFacts } from '#lib/server/research/facts.js';
import { PipelineError } from './draft';

/** Step 2: the person to write to, who must work at this startup. Null clears the choice. */
export async function choosePerson(startupId: number, contactId: number | null): Promise<void> {
	if (contactId !== null) {
		const [c] = await db
			.select({ id: contacts.id })
			.from(contacts)
			.where(and(eq(contacts.id, contactId), eq(contacts.startupId, startupId)));
		if (!c) throw new PipelineError('That person is not saved for this startup.');
	}
	await db.update(startups).set({ chosenContactId: contactId }).where(eq(startups.id, startupId));
}

/** One line in the email body: newlines would break the bullet. */
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * Step 3: the role and the {useful_point} line. The point's source is read from the saved fact,
 * never taken from the browser.
 */
export async function setPitch(
	startupId: number,
	input: { role: string; usefulPoint: { text: string; factId: number | null } | null }
): Promise<void> {
	const role = oneLine(input.role);
	if (!role) throw new PipelineError('Choose or type a role.');
	let point: UsefulPointRow | null = null;
	const text = input.usefulPoint ? oneLine(input.usefulPoint.text) : '';
	if (text) {
		point = { text, factId: null, sourceUrl: null, sourceName: null };
		const factId = input.usefulPoint?.factId ?? null;
		if (factId !== null) {
			const [f] = await db
				.select({ id: facts.id, sourceUrl: facts.sourceUrl, sourceName: facts.sourceName })
				.from(facts)
				.where(and(eq(facts.id, factId), eq(facts.startupId, startupId)));
			if (f) point = { text, factId: f.id, sourceUrl: f.sourceUrl, sourceName: f.sourceName };
		}
	}
	await db
		.update(startups)
		.set({ pitchRole: role, usefulPoint: point })
		.where(eq(startups.id, startupId));
}

export type UsefulSuggestion =
	{ status: 'ok'; point: UsefulPointRow } | { status: 'none'; reason: string };

/** "One thing you could help with": an AI sentence, or the honest reason there is none. */
export async function suggestUsefulPoint(
	startupId: number,
	avoid?: string
): Promise<UsefulSuggestion> {
	const [s] = await db
		.select({ name: startups.name })
		.from(startups)
		.where(eq(startups.id, startupId));
	if (!s) throw new PipelineError('That startup no longer exists.');
	const rows = openableFacts(
		await db
			.select({
				id: facts.id,
				text: facts.text,
				quote: facts.quote,
				kind: facts.kind,
				sourceUrl: facts.sourceUrl,
				sourceName: facts.sourceName
			})
			.from(facts)
			.where(eq(facts.startupId, startupId))
	);
	if (rows.length === 0)
		return { status: 'none', reason: 'Nothing saved yet about what they build.' };
	const { skillsSummary } = await getSettingsRow();
	if (!skillsSummary.trim())
		return { status: 'none', reason: 'Add your skills summary in Settings first.' };
	let out;
	try {
		out = await writeUsefulPoint({ company: s.name, facts: rows, skills: skillsSummary, avoid });
	} catch (e) {
		if (e instanceof AiError) throw new PipelineError(e.message);
		throw e;
	}
	const { point, factId, reason } = out.data;
	const fact = rows.find((f) => f.id === factId);
	if (!point || !fact)
		return { status: 'none', reason: reason || 'Nothing in your skills honestly fits.' };
	return {
		status: 'ok',
		point: { text: point, factId: fact.id, sourceUrl: fact.sourceUrl, sourceName: fact.sourceName }
	};
}

const COMPANY_LINK = /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/company\/([^/?#\s]+)\/?(\?.*)?$/i;
const PERSON_LINK = /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#\s]+)\/?(\?.*)?$/i;

/** A pasted LinkedIn link, cleaned to its canonical form, or an error the user can fix. */
export function cleanLinkedin(url: string, kind: 'company' | 'in'): string {
	const m = url.trim().match(kind === 'company' ? COMPANY_LINK : PERSON_LINK);
	if (!m)
		throw new PipelineError(
			`The link should look like https://www.linkedin.com/${kind}/${kind === 'company' ? 'acme' : 'name'}.`
		);
	return `https://www.linkedin.com/${kind}/${m[2]}`;
}

export async function setCompanyLinkedin(startupId: number, url: string): Promise<void> {
	await db
		.update(startups)
		.set({ linkedinUrl: cleanLinkedin(url, 'company') })
		.where(eq(startups.id, startupId));
}

export async function setPersonLinkedin(contactId: number, url: string): Promise<void> {
	await db
		.update(contacts)
		.set({ linkedinUrl: cleanLinkedin(url, 'in') })
		.where(eq(contacts.id, contactId));
}
