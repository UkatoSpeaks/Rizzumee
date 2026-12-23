// "Yes, sent", Reject, moving cards on Track replies, and the one follow-up. Nothing here sends email.
import { and, count, eq, gte, inArray, ne } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '#lib/server/db/index.js';
import {
	contacts,
	doNotContact,
	emails,
	startups,
	type EmailStatus
} from '#lib/server/db/schema.js';
import { getSettingsRow } from '#lib/server/db/queries.js';
import { assertMove, followUpDue, StatusError, type TrackStatus } from './status';
import { kolkataDayStart, sendsLeftFrom } from './limit';

export class SendError extends Error {
	/** Set when the user only needs to confirm (second person at the same company). */
	constructor(
		message: string,
		readonly confirm: 'second' | null = null
	) {
		super(message);
	}
}

export const sentInput = z.object({
	name: z.string().trim().min(1, 'Add the name of the person you wrote to.').max(120),
	/** Empty for a LinkedIn message. */
	to: z.union([z.literal(''), z.email('Add a valid email address in To.').trim().toLowerCase()]),
	subject: z.string().trim().max(200),
	opening: z.string().trim().min(1, 'Write an opening.').max(2000),
	body: z.string().min(1).max(20_000),
	unverifiedOk: z.boolean(),
	secondOk: z.boolean()
});
export type SentInput = z.infer<typeof sentInput>;

/** Emails the user said they sent today (Asia/Kolkata). Sample rows are practice and do not count. */
export async function sentToday(now = new Date()): Promise<number> {
	const [row] = await db
		.select({ n: count() })
		.from(emails)
		.innerJoin(contacts, eq(emails.contactId, contacts.id))
		.innerJoin(startups, eq(contacts.startupId, startups.id))
		.where(
			and(
				gte(emails.sentAt, kolkataDayStart(now)),
				eq(emails.channel, 'email'),
				eq(startups.isSample, false)
			)
		);
	return row?.n ?? 0;
}

async function load(id: number) {
	const [row] = await db
		.select({ email: emails, contact: contacts, startup: startups })
		.from(emails)
		.innerJoin(contacts, eq(emails.contactId, contacts.id))
		.innerJoin(startups, eq(contacts.startupId, startups.id))
		.where(eq(emails.id, id));
	if (!row) throw new SendError('That email no longer exists.');
	return row;
}

function move(from: EmailStatus, to: EmailStatus) {
	try {
		assertMove(from, to);
	} catch (e) {
		if (e instanceof StatusError) throw new SendError(e.message);
		throw e;
	}
}

/** Other people at this startup the user already wrote to. */
export async function othersContacted(startupId: number, contactId: number): Promise<string[]> {
	const rows = await db
		.select({ name: contacts.name })
		.from(emails)
		.innerJoin(contacts, eq(emails.contactId, contacts.id))
		.where(
			and(
				eq(contacts.startupId, startupId),
				ne(contacts.id, contactId),
				inArray(emails.status, ['sent', 'replied', 'interview', 'closed', 'bounced'])
			)
		);
	return [...new Set(rows.map((r) => r.name))];
}

/** Records the exact text the user says they sent. The daily limit is enforced here, on the server. */
export async function markSent(id: number, input: SentInput, now = new Date()) {
	const { email, contact, startup } = await load(id);
	move(email.status, 'sent');
	const isEmail = email.channel === 'email';

	if (isEmail) {
		if (!input.to) throw new SendError('Add a valid email address in To.');
		const settings = await getSettingsRow();
		if (!startup.isSample && sendsLeftFrom(settings.dailyLimit, await sentToday(now)) <= 0)
			throw new SendError(`Daily limit reached: ${settings.dailyLimit} today. Send more tomorrow.`);
		const blocked = await db
			.select({ value: doNotContact.value })
			.from(doNotContact)
			.where(inArray(doNotContact.value, [input.to, input.to.split('@')[1], startup.domain ?? '']));
		if (blocked.length > 0)
			throw new SendError('This person or company is on your do-not-contact list.');
		const sameVerified =
			contact.verification === 'verified' && contact.email?.toLowerCase() === input.to;
		if (!sameVerified && !input.unverifiedOk)
			throw new SendError('Confirm that you know this address is not verified.');
	}
	const others = await othersContacted(startup.id, contact.id);
	if (others.length > 0 && !input.secondOk)
		throw new SendError(`You already wrote to ${others.join(', ')} at ${startup.name}.`, 'second');

	await db.transaction(async (tx) => {
		if (isEmail && contact.email?.toLowerCase() !== input.to)
			await tx
				.update(contacts)
				.set({
					name: input.name,
					email: input.to,
					emailSource: 'Typed by you',
					verification: 'unverified'
				})
				.where(eq(contacts.id, contact.id));
		else await tx.update(contacts).set({ name: input.name }).where(eq(contacts.id, contact.id));
		// The status guard in WHERE stops a double click from recording it twice.
		const done = await tx
			.update(emails)
			.set({
				subject: input.subject,
				opening: input.opening,
				body: input.body,
				toAddress: isEmail ? input.to : null,
				status: 'sent',
				sentAt: now
			})
			.where(and(eq(emails.id, id), eq(emails.status, 'draft')))
			.returning({ id: emails.id });
		if (done.length === 0) throw new SendError('That email was already marked as sent.');
		await tx.update(startups).set({ status: 'drafted' }).where(eq(startups.id, startup.id));
	});
}

export async function setRejected(id: number, rejected: boolean): Promise<void> {
	const { email } = await load(id);
	const to: EmailStatus = rejected ? 'rejected' : 'draft';
	move(email.status, to);
	await db
		.update(emails)
		.set({ status: to })
		.where(and(eq(emails.id, id), eq(emails.status, email.status)));
}

/** A card moved by hand on Track replies. */
export async function moveCard(id: number, to: TrackStatus, now = new Date()): Promise<void> {
	const { email } = await load(id);
	move(email.status, to);
	const replied = to === 'replied' || to === 'interview';
	await db
		.update(emails)
		.set({ status: to, ...(replied && !email.repliedAt ? { repliedAt: now } : {}) })
		.where(and(eq(emails.id, id), eq(emails.status, email.status)));
}

export const FOLLOW_UP_OPENING =
	'I wanted to follow up on my note from last week in case it got buried. A short reply either way would help a lot.';

/** The one follow-up: a draft the user checks on Check emails like any other. */
export async function createFollowUp(id: number, now = new Date()): Promise<number> {
	const { email } = await load(id);
	const existing = await db
		.select({ id: emails.id })
		.from(emails)
		.where(and(eq(emails.contactId, email.contactId), eq(emails.type, 'follow_up')));
	if (!followUpDue(email, existing.length > 0, now))
		throw new SendError(
			'A follow-up is only offered once, 5 days after sending, before any reply.'
		);
	const [row] = await db
		.insert(emails)
		.values({
			contactId: email.contactId,
			type: 'follow_up',
			channel: email.channel,
			subject: email.subject.startsWith('Re:') ? email.subject : `Re: ${email.subject}`,
			opening: FOLLOW_UP_OPENING,
			toAddress: email.toAddress
		})
		.returning({ id: emails.id });
	return row.id;
}
