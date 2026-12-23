// Reads and writes that pages need. Email status changes live in lib/server/mail and pipeline.
import {
	and,
	asc,
	count,
	desc,
	eq,
	gte,
	inArray,
	isNull,
	ne,
	notExists,
	notInArray,
	or
} from 'drizzle-orm';
import { DEFAULT_BODY, DEFAULT_ROLE, DEFAULT_SUBJECT } from '#lib/template.js';
import type {
	Card,
	Draft,
	Fact,
	Person,
	Settings,
	Startup,
	StartupDetail,
	Stats
} from '#lib/types/index.js';
import { kolkataDayStart, sendsLeftFrom } from '#lib/server/mail/limit.js';
import { othersContacted, sentToday } from '#lib/server/mail/sent.js';
import { followUpDue, TRACK_STATUSES } from '#lib/server/mail/status.js';
import { linkedinSearch } from '#lib/server/funding/match.js';
import { personRank, type NewStartupRecord } from '#lib/server/research/run.js';
import { calculateScore } from '#lib/server/pipeline/score.js';
import { bySending } from '#lib/steps.js';
import { db } from './index';
import { contacts, emails, facts, settings, startups } from './schema';

type SettingsRow = typeof settings.$inferSelect;

export async function getSettingsRow(): Promise<SettingsRow> {
	const [row] = await db.select().from(settings).where(eq(settings.id, 1));
	if (row) return row;
	const [created] = await db
		.insert(settings)
		.values({ id: 1, subjectTemplate: DEFAULT_SUBJECT, bodyTemplate: DEFAULT_BODY })
		.onConflictDoNothing()
		.returning();
	return created ?? (await db.select().from(settings).where(eq(settings.id, 1)))[0];
}

export async function getSettings(): Promise<Settings> {
	const row = await getSettingsRow();
	return {
		dailyLimit: row.dailyLimit,
		subjectTemplate: row.subjectTemplate,
		bodyTemplate: row.bodyTemplate,
		linkedinTemplate: row.linkedinTemplate,
		skillsSummary: row.skillsSummary,
		resumeFileName: row.resumeFileName,
		disabledFinders: row.disabledFinders
	};
}

export async function saveSettings(values: Partial<Omit<SettingsRow, 'id'>>): Promise<void> {
	await getSettingsRow();
	await db.update(settings).set(values).where(eq(settings.id, 1));
}

// A removed startup keeps its drafts for Undo, but they leave Check emails.
const waitingDraft = and(eq(emails.status, 'draft'), ne(startups.status, 'skipped'));

export async function navCounts() {
	const [s] = await db.select({ n: count() }).from(startups).where(eq(startups.status, 'new'));
	const [d] = await db
		.select({ n: count() })
		.from(emails)
		.innerJoin(contacts, eq(emails.contactId, contacts.id))
		.innerJoin(startups, eq(contacts.startupId, startups.id))
		.where(waitingDraft);
	const [t] = await db.select({ n: count() }).from(emails).where(eq(emails.status, 'sent'));
	const limit = (await getSettingsRow()).dailyLimit;
	return {
		toCheck: s?.n ?? 0,
		draftsWaiting: d?.n ?? 0,
		waitingReply: t?.n ?? 0,
		sendsLeft: sendsLeftFrom(limit, await sentToday())
	};
}

const sourceName = (url: string | null) => {
	if (!url) return 'Added by you';
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch {
		return url;
	}
};

function toStartup(r: typeof startups.$inferSelect): Startup {
	return {
		id: String(r.id),
		name: r.name,
		domain: r.domain,
		linkedinUrl: r.linkedinUrl,
		description: r.description,
		round: r.round,
		amountUsd: r.amountUsd,
		amountText: r.amountText,
		fundedAt: r.fundedAt?.toISOString() ?? null,
		location: r.location,
		score: r.score,
		reasons: r.scoreReasons,
		sourceName: r.isSample ? `${sourceName(r.sourceUrl)} (sample)` : sourceName(r.sourceUrl),
		sourceUrl: r.sourceUrl,
		status: r.status,
		decidedAt: r.decidedAt?.toISOString() ?? null,
		researchedAt: r.researchedAt?.toISOString() ?? null,
		lastError: r.lastError,
		websiteGuess: r.websiteGuess,
		websiteChecked: r.websiteCheckedAt !== null,
		chosenContactId: r.chosenContactId,
		pitchRole: r.pitchRole,
		usefulPoint: r.usefulPoint,
		isSample: r.isSample
	};
}

/** Startups waiting for Keep or Skip, plus those decided today (so Undo survives a reload). */
export async function startupsForToday(now = new Date()): Promise<Startup[]> {
	const rows = await db
		.select()
		.from(startups)
		.where(or(eq(startups.status, 'new'), gte(startups.decidedAt, kolkataDayStart(now))))
		.orderBy(desc(startups.score), asc(startups.id));
	return rows.map(toStartup);
}

/** Every kept startup until an email to it is sent or the user removes it. Never by date. */
export async function yourStartups(): Promise<Startup[]> {
	const sent = db
		.select({ id: emails.id })
		.from(emails)
		.innerJoin(contacts, eq(emails.contactId, contacts.id))
		.where(
			and(eq(contacts.startupId, startups.id), notInArray(emails.status, ['draft', 'rejected']))
		);
	const rows = await db
		.select()
		.from(startups)
		.where(and(inArray(startups.status, ['kept', 'drafted', 'needs_fact']), notExists(sent)))
		.orderBy(desc(startups.score), asc(startups.id));
	return bySending(rows.map(toStartup));
}

/** Skipped and removed startups, latest first, for "Bring back". */
export async function skippedStartups(): Promise<Startup[]> {
	// shortcut: only the latest 50 show, page it if older skips are ever needed.
	const rows = await db
		.select()
		.from(startups)
		.where(eq(startups.status, 'skipped'))
		.orderBy(desc(startups.decidedAt), asc(startups.id))
		.limit(50);
	return rows.map(toStartup);
}

const VERIFIED_LABEL = {
	verified: 'verified',
	catch_all: 'catch_all',
	unverified: 'unverified',
	unknown: 'unverified'
} as const;

/** Everything the startup page shows. People: founders, then CEO or CTO, then everyone else. */
export async function startupPage(id: number): Promise<StartupDetail | null> {
	const [row] = await db.select().from(startups).where(eq(startups.id, id));
	if (!row) return null;
	const [factRows, unordered] = await Promise.all([
		db.select().from(facts).where(eq(facts.startupId, id)).orderBy(asc(facts.id)),
		db.select().from(contacts).where(eq(contacts.startupId, id)).orderBy(asc(contacts.id))
	]);
	// Stable sort: within a rank, people keep the order they were saved in.
	const people = unordered.sort((a, b) => personRank(a) - personRank(b));
	const drafts = people.length
		? await db
				.select({ contactId: emails.contactId, status: emails.status, channel: emails.channel })
				.from(emails)
				.where(
					and(
						inArray(
							emails.contactId,
							people.map((p) => p.id)
						),
						eq(emails.type, 'first')
					)
				)
		: [];
	return {
		startup: toStartup(row),
		facts: factRows.map((f) => ({
			id: f.id,
			text: f.text,
			sourceUrl: f.sourceUrl,
			sourceName: f.sourceName,
			quote: null,
			kind: f.kind
		})),
		people: people.map((c): Person => {
			const draft = drafts.find((d) => d.contactId === c.id);
			return {
				id: c.id,
				name: c.name,
				role: c.role,
				linkedinUrl: c.linkedinUrl,
				linkedinSearch: linkedinSearch(c.name, row.name),
				isFounder: c.isFounder,
				source: c.source,
				// Hidden until the user presses Reveal; a typed one shows at once.
				email: c.revealStatus === 'found' ? c.email : null,
				emailSource: c.emailSource,
				verification: VERIFIED_LABEL[c.verification],
				revealStatus: c.revealStatus,
				revealError: c.revealError,
				draft: draft ? { status: draft.status, channel: draft.channel } : null
			};
		})
	};
}

export async function findStartupByDomain(domain: string) {
	const [row] = await db
		.select({ id: startups.id, name: startups.name })
		.from(startups)
		.where(eq(startups.domain, domain));
	return row ?? null;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Adds people by name; one already saved for this startup keeps its row (and any revealed email). */
export async function addPeople(
	tx: Tx | typeof db,
	startupId: number,
	people: { name: string; role: string; linkedinUrl: string | null; isFounder: boolean }[],
	source: 'article' | 'site' | 'manual'
) {
	for (const p of people) {
		await tx
			.insert(contacts)
			.values({
				startupId,
				name: p.name,
				role: p.role,
				linkedinUrl: p.linkedinUrl,
				isFounder: p.isFounder,
				source
			})
			.onConflictDoNothing();
		// A link found later fills a person that had none; it never replaces one.
		if (p.linkedinUrl)
			await tx
				.update(contacts)
				.set({ linkedinUrl: p.linkedinUrl })
				.where(
					and(
						eq(contacts.startupId, startupId),
						eq(contacts.name, p.name),
						isNull(contacts.linkedinUrl)
					)
				);
	}
}

async function saveFacts(tx: Tx, startupId: number, found: NewStartupRecord['facts']) {
	if (found.length === 0) return;
	await tx.insert(facts).values(
		found.map((f) => ({
			startupId,
			text: f.text,
			quote: f.quote,
			sourceUrl: f.sourceUrl,
			sourceName: f.sourceName,
			kind: f.kind
		}))
	);
}

/** A startup the user pasted. If a feed already found it (same name, no website yet), that row is filled in. */
export async function insertResearchedStartup(r: NewStartupRecord): Promise<number> {
	return db.transaction(async (tx) => {
		const { facts: found, people, ...rest } = r;
		const [same] = await tx.select().from(startups).where(eq(startups.nameKey, r.nameKey));
		let id: number;
		if (same && (same.domain === null || same.domain === r.domain)) {
			id = same.id;
			await tx
				.update(startups)
				.set({ ...rest, researchedAt: new Date(), lastError: null })
				.where(eq(startups.id, id));
		} else {
			// Two different companies can share a name; the domain keeps them apart.
			const key = same ? `${r.nameKey}#${r.domain}` : r.nameKey;
			[{ id }] = await tx
				.insert(startups)
				.values({ ...rest, nameKey: key, researchedAt: new Date() })
				.returning({ id: startups.id });
		}
		await saveFacts(tx, id, found);
		await addPeople(tx, id, people, 'site');
		return id;
	});
}

/** Research results for a startup that a feed found. Funding from the article stays when the site says nothing. */
export async function updateResearchedStartup(id: number, r: NewStartupRecord): Promise<number> {
	return db.transaction(async (tx) => {
		const [old] = await tx.select().from(startups).where(eq(startups.id, id));
		if (!old) throw new Error('That startup no longer exists.');
		const round = r.round ?? old.round;
		const fundedAt = r.fundedAt ?? old.fundedAt;
		const { score, reasons } =
			r.round === null && old.round !== null
				? calculateScore({ ...r.signals, round, fundedAt }, new Date())
				: { score: r.score, reasons: r.scoreReasons };
		await tx
			.update(startups)
			.set({
				description: r.description,
				location: r.location ?? old.location,
				round,
				amountUsd: r.amountUsd ?? old.amountUsd,
				fundedAt,
				score,
				scoreReasons: reasons,
				signals: r.signals,
				aiModel: r.aiModel,
				linkedinUrl: old.linkedinUrl ?? r.linkedinUrl,
				siteEmails: r.siteEmails,
				researchedAt: new Date(),
				lastError: null
			})
			.where(eq(startups.id, id));
		await tx.delete(facts).where(eq(facts.startupId, id));
		await saveFacts(tx, id, r.facts);
		await addPeople(tx, id, r.people, 'site');
		return id;
	});
}

/** Drafts waiting on Check emails, oldest first. */
export async function draftsWaiting(): Promise<Draft[]> {
	const rows = await db
		.select({ email: emails, contact: contacts, startup: startups })
		.from(emails)
		.innerJoin(contacts, eq(emails.contactId, contacts.id))
		.innerJoin(startups, eq(contacts.startupId, startups.id))
		.where(waitingDraft)
		.orderBy(asc(emails.createdAt), asc(emails.id));
	if (rows.length === 0) return [];
	const factRows = await db
		.select()
		.from(facts)
		.where(
			inArray(
				facts.startupId,
				rows.map((r) => r.startup.id)
			)
		)
		.orderBy(asc(facts.id));
	const pages = new Map<number, StartupDetail | null>();
	const out: Draft[] = [];
	for (const { email, contact, startup } of rows) {
		if (!pages.has(startup.id)) pages.set(startup.id, await startupPage(startup.id));
		const detail = pages.get(startup.id);
		// Hidden until revealed or typed, as on the startup page.
		const known = contact.revealStatus === 'found' ? contact.email : null;
		out.push({
			id: String(email.id),
			startupId: String(startup.id),
			contactId: contact.id,
			startup: detail?.startup ?? toStartup(startup),
			people: detail?.people ?? [],
			company: startup.name,
			isSample: startup.isSample,
			type: email.type,
			channel: email.channel,
			othersContacted: await othersContacted(startup.id, contact.id),
			contact: {
				name: contact.name,
				role: contact.role,
				email: email.toAddress ?? known ?? '',
				verified: contact.verification === 'verified',
				verification: VERIFIED_LABEL[contact.verification],
				linkedinUrl: contact.linkedinUrl ?? linkedinSearch(contact.name, startup.name),
				emailSource: known
					? (contact.emailSource ?? 'Typed by you')
					: 'No address yet. Type it in To.'
			},
			subject: email.subject,
			opening: email.opening,
			role: startup.pitchRole ?? DEFAULT_ROLE,
			usefulPoint: startup.usefulPoint?.text ?? '',
			model: email.openingModel,
			versions: email.openingVersions,
			facts: factRows
				.filter((f) => f.startupId === startup.id)
				.map((f): Fact => ({
					id: f.id,
					text: f.text,
					sourceUrl: f.sourceUrl,
					sourceName: f.sourceName,
					quote: email.factQuotes[String(f.id)] ?? null
				}))
		});
	}
	return out;
}

/** Cards for Track replies, newest sent first. */
export async function trackCards(now = new Date()): Promise<Card[]> {
	const rows = await db
		.select({ email: emails, contact: contacts, startup: startups })
		.from(emails)
		.innerJoin(contacts, eq(emails.contactId, contacts.id))
		.innerJoin(startups, eq(contacts.startupId, startups.id))
		.where(inArray(emails.status, [...TRACK_STATUSES]))
		.orderBy(desc(emails.sentAt), desc(emails.id));
	const followUps = new Set(
		(await db.select({ c: emails.contactId }).from(emails).where(eq(emails.type, 'follow_up'))).map(
			(r) => r.c
		)
	);
	return rows.map(({ email, contact, startup }) => ({
		id: String(email.id),
		startupId: String(startup.id),
		company: startup.name,
		name: contact.name,
		role: contact.role,
		channel: email.channel,
		type: email.type,
		subject: email.subject,
		to: email.toAddress,
		status: email.status as Card['status'],
		sentAt: email.sentAt?.toISOString() ?? null,
		followUpDue: followUpDue(email, followUps.has(contact.id), now)
	}));
}

export async function emailStats(): Promise<Stats> {
	const rows = await db
		.select({ status: emails.status, repliedAt: emails.repliedAt, sample: startups.isSample })
		.from(emails)
		.innerJoin(contacts, eq(emails.contactId, contacts.id))
		.innerJoin(startups, eq(contacts.startupId, startups.id))
		.where(and(eq(emails.type, 'first'), inArray(emails.status, [...TRACK_STATUSES])));
	const real = rows.filter((r) => !r.sample);
	const sent = real.length;
	const replies = real.filter((r) => r.repliedAt !== null).length;
	return {
		sent,
		replies,
		replyRate: sent > 0 ? Math.round((replies / sent) * 100) : null,
		interviews: real.filter((r) => r.status === 'interview').length,
		bounces: real.filter((r) => r.status === 'bounced').length
	};
}
