// Keep and Skip, and writing the draft for a kept startup. Owns the draft's creation and its opening.
import { and, eq, inArray, ne } from 'drizzle-orm';
import { db } from '#lib/server/db/index.js';
import { contacts, emails, facts, startups, type FactKind } from '#lib/server/db/schema.js';
import { getSettingsRow } from '#lib/server/db/queries.js';
import { writeOpening } from '#lib/server/ai/index.js';
import type { OpeningVersion } from '#lib/server/ai/schemas.js';
import { openableFacts } from '#lib/server/research/facts.js';
import { isFounderRole } from '#lib/server/research/run.js';
import { normalizeDomain, parsePublicUrl } from '#lib/server/research/safe-url.js';
import { addPeople } from '#lib/server/db/queries.js';
import { DEFAULT_ROLE, fill, firstName } from '#lib/template.js';

export class PipelineError extends Error {}

/** The AI's versions as saved on the draft. Version 1 becomes the opening until the user picks. */
export function savedVersions(versions: OpeningVersion[]) {
	const saved = versions.map((v) => ({
		angle: v.angle,
		opening: v.opening,
		factQuotes: Object.fromEntries(v.uses.map((u) => [String(u.factId), u.words]))
	}));
	const first = saved[0];
	if (!first) throw new PipelineError('The AI returned no opening.');
	return { opening: first.opening, factQuotes: first.factQuotes, openingVersions: saved };
}

const message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export async function decide(id: number, decision: 'kept' | 'skipped'): Promise<void> {
	const done = await db
		.update(startups)
		.set({ status: decision, decidedAt: new Date(), lastError: null })
		.where(and(eq(startups.id, id), eq(startups.status, 'new')))
		.returning({ id: startups.id });
	if (done.length === 0) throw new PipelineError('That startup was already decided.');
}

/** "Remove" from Your startups. Drafts and people stay, so Undo or "Bring back" loses nothing. */
export async function removeStartup(id: number): Promise<void> {
	const done = await db
		.update(startups)
		.set({ status: 'skipped', decidedAt: new Date() })
		.where(and(eq(startups.id, id), inArray(startups.status, ['kept', 'drafted', 'needs_fact'])))
		.returning({ id: startups.id });
	if (done.length === 0) throw new PipelineError('That startup is not in your list.');
}

/** "Bring back" a skipped or removed startup to Your startups: drafted if a draft is waiting. */
export async function bringBack(id: number): Promise<void> {
	const [draft] = await db
		.select({ id: emails.id })
		.from(emails)
		.innerJoin(contacts, eq(emails.contactId, contacts.id))
		.where(and(eq(contacts.startupId, id), eq(emails.status, 'draft')))
		.limit(1);
	const done = await db
		.update(startups)
		.set({ status: draft ? 'drafted' : 'kept', decidedAt: new Date() })
		.where(and(eq(startups.id, id), eq(startups.status, 'skipped')))
		.returning({ id: startups.id });
	if (done.length === 0) throw new PipelineError('That startup is not skipped.');
}

/** Puts a decided startup back to new. Its unsent drafts go; a sent email blocks the undo. */
export async function undoDecision(id: number): Promise<void> {
	await db.transaction(async (tx) => {
		const people = await tx
			.select({ id: contacts.id })
			.from(contacts)
			.where(eq(contacts.startupId, id));
		const ids = people.map((c) => c.id);
		if (ids.length > 0) {
			const own = await tx
				.select({ status: emails.status })
				.from(emails)
				.where(inArray(emails.contactId, ids));
			if (own.some((e) => e.status !== 'draft' && e.status !== 'rejected'))
				throw new PipelineError(
					'An email to this startup was already sent, so this cannot be undone.'
				);
			await tx.delete(emails).where(inArray(emails.contactId, ids));
		}
		const done = await tx
			.update(startups)
			.set({ status: 'new', decidedAt: null, lastError: null })
			.where(
				and(
					eq(startups.id, id),
					inArray(startups.status, ['kept', 'skipped', 'drafted', 'needs_fact'])
				)
			)
			.returning({ id: startups.id });
		if (done.length === 0) throw new PipelineError('Nothing to undo for that startup.');
	});
}

/** Facts the opening may use, best first. Trivia (batch, founding story, user count) is left out. */
async function factsFor(startupId: number) {
	const rows = await db
		.select({ id: facts.id, text: facts.text, quote: facts.quote, kind: facts.kind })
		.from(facts)
		.where(eq(facts.startupId, startupId));
	return openableFacts(rows);
}

/** A fact the user pasted with its source, for a startup that needs a better fact. */
export async function addFact(
	startupId: number,
	input: { text: string; sourceUrl: string; kind: Exclude<FactKind, 'trivia'> }
): Promise<void> {
	let source: URL;
	try {
		source = parsePublicUrl(input.sourceUrl);
	} catch (e) {
		throw new PipelineError(message(e));
	}
	const [startup] = await db
		.select({ status: startups.status })
		.from(startups)
		.where(eq(startups.id, startupId));
	if (startup?.status !== 'needs_fact')
		throw new PipelineError('Only a startup that needs a better fact takes a pasted one.');
	// The user's own words are the supporting sentence: there is no page text to match.
	await db.insert(facts).values({
		startupId,
		text: input.text,
		quote: input.text,
		sourceUrl: source.href,
		sourceName: 'Added by you',
		kind: input.kind
	});
	await db
		.update(startups)
		.set({ status: 'kept', lastError: null })
		.where(eq(startups.id, startupId));
}

/**
 * With no openable fact there is no draft: the startup is marked needs_fact, shown as "needs a
 * better fact" (AGENTS.md 7). AI failures are saved on the startup and shown.
 */
export type DraftOutcome =
	| { status: 'needs_fact' }
	| { status: 'failed'; error: string }
	| { status: 'drafted'; model: string; requests: number; fallback: string | null };

/** Writes the first draft to one chosen person: an email, or a LinkedIn note when there is no email. */
export async function writeDraft(
	contactId: number,
	channel: 'email' | 'linkedin' = 'email'
): Promise<DraftOutcome> {
	const [row] = await db
		.select({ contact: contacts, startup: startups })
		.from(contacts)
		.innerJoin(startups, eq(contacts.startupId, startups.id))
		.where(eq(contacts.id, contactId));
	if (!row) throw new PipelineError('That person no longer exists.');
	const { contact, startup } = row;
	if (!['kept', 'needs_fact', 'drafted'].includes(startup.status))
		throw new PipelineError('Keep the startup first.');
	const startupId = startup.id;
	const already = await db
		.select({ id: emails.id })
		.from(emails)
		.where(eq(emails.contactId, contactId));
	if (already.length > 0) throw new PipelineError(`There is already a draft for ${contact.name}.`);
	const found = await factsFor(startupId);
	if (found.length === 0) {
		await db
			.update(startups)
			.set({ status: 'needs_fact', lastError: null })
			.where(eq(startups.id, startupId));
		return { status: 'needs_fact' };
	}

	const settings = await getSettingsRow();
	let result;
	try {
		result = await writeOpening({
			company: startup.name,
			facts: found,
			skills: settings.skillsSummary,
			template: channel === 'email' ? settings.bodyTemplate : settings.linkedinTemplate
		});
	} catch (e) {
		await db
			.update(startups)
			.set({ lastError: message(e) })
			.where(eq(startups.id, startupId));
		return { status: 'failed', error: message(e) };
	}

	await db.transaction(async (tx) => {
		const existing = await tx
			.select({ id: emails.id })
			.from(emails)
			.where(eq(emails.contactId, contactId));
		if (existing.length > 0) return; // a double click wrote it already
		await tx.insert(emails).values({
			contactId,
			channel,
			subject:
				channel === 'email'
					? fill(settings.subjectTemplate, {
							firstName: firstName(contact.name),
							company: startup.name,
							role: startup.pitchRole ?? DEFAULT_ROLE
						})
					: '',
			...savedVersions(result.data.versions),
			openingModel: result.model
		});
		await tx
			.update(startups)
			.set({ status: 'drafted', lastError: null })
			.where(eq(startups.id, startupId));
	});
	return {
		status: 'drafted',
		model: result.model,
		requests: result.requests,
		fallback: result.fallback
	};
}

/** "Rewrite opening": a fresh AI opening for a draft, saved on it. */
export async function rewriteOpening(emailId: number, current: string) {
	const [row] = await db
		.select({ email: emails, startup: startups })
		.from(emails)
		.innerJoin(contacts, eq(emails.contactId, contacts.id))
		.innerJoin(startups, eq(contacts.startupId, startups.id))
		.where(eq(emails.id, emailId));
	if (!row || row.email.status !== 'draft')
		throw new PipelineError('Only a draft can be rewritten.');
	const found = await factsFor(row.startup.id);
	if (found.length === 0)
		throw new PipelineError('This startup has no fact good enough to open an email with.');
	const settings = await getSettingsRow();
	const result = await writeOpening({
		company: row.startup.name,
		facts: found,
		skills: settings.skillsSummary,
		template: row.email.channel === 'email' ? settings.bodyTemplate : settings.linkedinTemplate,
		avoid: current.trim() || row.email.opening
	});
	const saved = savedVersions(result.data.versions);
	await db
		.update(emails)
		.set({ ...saved, openingModel: result.model })
		.where(and(eq(emails.id, emailId), eq(emails.status, 'draft')));
	return {
		opening: saved.opening,
		factQuotes: saved.factQuotes,
		versions: saved.openingVersions,
		model: result.model,
		fallback: result.fallback
	};
}

/** "Add website": typed by the user, so it is trusted as the company's site. */
export async function setWebsite(startupId: number, website: string): Promise<void> {
	let domain: string;
	try {
		domain = normalizeDomain(website);
	} catch (e) {
		throw new PipelineError(message(e));
	}
	const [taken] = await db
		.select({ id: startups.id, name: startups.name })
		.from(startups)
		.where(eq(startups.domain, domain));
	if (taken && taken.id !== startupId)
		throw new PipelineError(`${domain} already belongs to ${taken.name} in your list.`);
	await db.update(startups).set({ domain, websiteGuess: null }).where(eq(startups.id, startupId));
}

/** "No" on "Is this them?": that domain is never suggested for this startup again. */
export async function rejectWebsiteGuess(startupId: number): Promise<void> {
	const [s] = await db
		.select({ guess: startups.websiteGuess, rejected: startups.websiteRejected })
		.from(startups)
		.where(eq(startups.id, startupId));
	if (!s?.guess) return;
	await db
		.update(startups)
		.set({ websiteGuess: null, websiteRejected: [...new Set([...s.rejected, s.guess.domain])] })
		.where(eq(startups.id, startupId));
}

/** A person the user adds by hand. A LinkedIn link must be a linkedin.com/in/ profile. */
export async function addPerson(
	startupId: number,
	p: { name: string; role: string; linkedinUrl: string }
): Promise<void> {
	const link = p.linkedinUrl.trim();
	if (link && !/^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/in\/[^/?#\s]+\/?$/i.test(link))
		throw new PipelineError('The LinkedIn link should look like https://www.linkedin.com/in/name.');
	await addPeople(
		db,
		startupId,
		[{ name: p.name, role: p.role, linkedinUrl: link || null, isFounder: isFounderRole(p.role) }],
		'manual'
	);
}

/** "Add email myself". Never marked verified. */
export async function setEmailByHand(contactId: number, email: string): Promise<void> {
	const done = await db
		.update(contacts)
		.set({
			email,
			emailSource: 'Added by you',
			verification: 'unverified',
			revealStatus: 'found',
			revealError: null
		})
		.where(and(eq(contacts.id, contactId), ne(contacts.revealStatus, 'searching')))
		.returning({ id: contacts.id });
	if (done.length === 0) throw new PipelineError('A search for this person is still running.');
}

async function loadDraft(emailId: number) {
	const [row] = await db
		.select({ email: emails, contact: contacts })
		.from(emails)
		.innerJoin(contacts, eq(emails.contactId, contacts.id))
		.where(eq(emails.id, emailId));
	if (!row || row.email.status !== 'draft') throw new PipelineError('Only a draft can be changed.');
	return row;
}

/**
 * "Switch person" on Check emails: the draft moves to another person at the same company, so
 * "Yes, sent" records it against the right person and never renames the first one.
 */
export async function switchDraftPerson(emailId: number, contactId: number): Promise<void> {
	const { email, contact } = await loadDraft(emailId);
	if (email.type !== 'first') throw new PipelineError('A follow-up goes to the same person.');
	if (contactId === contact.id) return;
	const [next] = await db
		.select({ id: contacts.id, name: contacts.name })
		.from(contacts)
		.where(and(eq(contacts.id, contactId), eq(contacts.startupId, contact.startupId)));
	if (!next) throw new PipelineError('That person is not saved for this startup.');
	const [taken] = await db
		.select({ status: emails.status })
		.from(emails)
		.where(and(eq(emails.contactId, contactId), eq(emails.type, 'first')));
	if (taken)
		throw new PipelineError(
			taken.status === 'draft'
				? `There is already a draft for ${next.name}. Open it from the list.`
				: `You already wrote to ${next.name}.`
		);
	await db.transaction(async (tx) => {
		const moved = await tx
			.update(emails)
			// The address typed for the first person is not theirs: To refills from the new person.
			.set({ contactId, toAddress: null })
			.where(and(eq(emails.id, emailId), eq(emails.status, 'draft')))
			.returning({ id: emails.id });
		if (moved.length === 0) throw new PipelineError('Only a draft can be changed.');
		await tx
			.update(startups)
			.set({ chosenContactId: contactId })
			.where(eq(startups.id, contact.startupId));
	});
}

/** "Write a LinkedIn message" when no email was found: the same opening, as a LinkedIn note. */
export async function draftToLinkedin(emailId: number): Promise<void> {
	await loadDraft(emailId);
	await db
		.update(emails)
		.set({ channel: 'linkedin', subject: '', toAddress: null })
		.where(and(eq(emails.id, emailId), eq(emails.status, 'draft')));
}
