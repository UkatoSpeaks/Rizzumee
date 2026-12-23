// Tables from AGENTS.md section 5. Timestamps are stored in UTC (timestamptz).
import {
	boolean,
	integer,
	jsonb,
	pgTable,
	serial,
	text,
	timestamp,
	doublePrecision,
	uniqueIndex
} from 'drizzle-orm/pg-core';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export interface ScoreReasonRow {
	text: string;
	/** null means the information was missing, so it is neither a fit nor a miss. */
	fits: boolean | null;
}

/** What the AI pulled out of the pages. The score is calculated from these in code. */
export interface Signals {
	isAiProduct: boolean | null;
	isB2bSaas: boolean | null;
	teamSize: number | null;
	hiring: boolean | null;
	remote: boolean | null;
}

export interface UsefulPointRow {
	text: string;
	/** The saved fact it rests on, shown as its source. Null when the user wrote it from scratch. */
	factId: number | null;
	sourceUrl: string | null;
	sourceName: string | null;
}

export const startups = pgTable('startups', {
	id: serial('id').primaryKey(),
	name: text('name').notNull(),
	/** Lowercase name without "labs", "technologies" and the like, so two feeds' reports merge. */
	nameKey: text('name_key').notNull().unique(),
	/** Null until a website is confirmed from the article's own links or typed by the user. */
	domain: text('domain').unique(),
	linkedinUrl: text('linkedin_url'),
	description: text('description').notNull().default(''),
	location: text('location'),
	round: text('round'),
	amountUsd: integer('amount_usd'),
	/** The amount as the article wrote it ("Rs 75 Cr"), when it was not in US dollars. */
	amountText: text('amount_text'),
	fundedAt: timestamp('funded_at', { withTimezone: true }),
	sourceUrl: text('source_url'),
	score: integer('score').notNull().default(0),
	scoreReasons: jsonb('score_reasons').$type<ScoreReasonRow[]>().notNull().default([]),
	signals: jsonb('signals').$type<Signals>(),
	/** Work addresses printed on the startup's own pages, read during research. */
	siteEmails: jsonb('site_emails').$type<string[]>().notNull().default([]),
	researchedAt: timestamp('researched_at', { withTimezone: true }),
	/** A site whose page names the company but nothing else matched: the user answers "Is this them?". */
	websiteGuess: jsonb('website_guess').$type<{ domain: string; title: string; url: string }>(),
	/** Domains the user said are not this company, so they are never suggested again. */
	websiteRejected: jsonb('website_rejected').$type<string[]>().notNull().default([]),
	websiteCheckedAt: timestamp('website_checked_at', { withTimezone: true }),
	/** new -> kept -> drafted | needs_fact, or new -> skipped. */
	status: text('status', { enum: ['new', 'kept', 'skipped', 'drafted', 'needs_fact'] })
		.notNull()
		.default('new'),
	decidedAt: timestamp('decided_at', { withTimezone: true }),
	lastError: text('last_error'),
	/** Step 2 on the startup page: the person the user chose to write to. */
	chosenContactId: integer('chosen_contact_id'),
	/** Step 3: the role the email asks for, filling {role}. Null until the user confirms it. */
	pitchRole: text('pitch_role'),
	/** Step 3: one sentence for {useful_point}, with the fact it rests on. Null leaves the line out. */
	usefulPoint: jsonb('useful_point').$type<UsefulPointRow>(),
	aiModel: text('ai_model'),
	isSample: boolean('is_sample').notNull().default(false),
	createdAt: createdAt()
});

/** Best first: the order facts are offered to the opening writer. Trivia never opens an email. */
export const FACT_KINDS = [
	'funding',
	'product',
	'hiring',
	'technical',
	'customer',
	'trivia'
] as const;
export type FactKind = (typeof FACT_KINDS)[number];

export const facts = pgTable('facts', {
	id: serial('id').primaryKey(),
	startupId: integer('startup_id')
		.notNull()
		.references(() => startups.id, { onDelete: 'cascade' }),
	text: text('text').notNull(),
	/** The exact sentence on the page that supports the fact. */
	quote: text('quote').notNull(),
	sourceUrl: text('source_url').notNull(),
	sourceName: text('source_name').notNull(),
	/** What the fact is about. Trivia is kept for reading but never opens an email. */
	kind: text('kind', { enum: FACT_KINDS }).notNull().default('trivia'),
	fetchedAt: timestamp('fetched_at', { withTimezone: true }).notNull().defaultNow()
});

export const VERIFICATIONS = ['verified', 'unverified', 'catch_all', 'unknown'] as const;
export type Verification = (typeof VERIFICATIONS)[number];

export const contacts = pgTable(
	'contacts',
	{
		id: serial('id').primaryKey(),
		startupId: integer('startup_id')
			.notNull()
			.references(() => startups.id, { onDelete: 'cascade' }),
		name: text('name').notNull().default(''),
		role: text('role').notNull().default(''),
		/** Only from the startup's site or the funding article. LinkedIn itself is never read. */
		linkedinUrl: text('linkedin_url'),
		/** Where the person was found. */
		source: text('source', { enum: ['article', 'site', 'manual'] })
			.notNull()
			.default('site'),
		isFounder: boolean('is_founder').notNull().default(false),
		email: text('email'),
		emailSource: text('email_source'),
		verification: text('verification', { enum: VERIFICATIONS }).notNull().default('unknown'),
		/** hidden until "Reveal email"; searching is the claim that stops a double click paying twice. */
		revealStatus: text('reveal_status', { enum: ['hidden', 'searching', 'found', 'not_found'] })
			.notNull()
			.default('hidden'),
		revealStartedAt: timestamp('reveal_started_at', { withTimezone: true }),
		revealError: text('reveal_error')
	},
	(t) => [uniqueIndex('contacts_startup_name_unique').on(t.startupId, t.name)]
);

/** Every finder answer, found or not, so the same person is never paid for twice. */
export const finderLookups = pgTable('finder_lookups', {
	id: serial('id').primaryKey(),
	contactId: integer('contact_id')
		.notNull()
		.references(() => contacts.id, { onDelete: 'cascade' }),
	provider: text('provider').notNull(),
	result: text('result', { enum: ['found', 'not_found', 'error'] }).notNull(),
	email: text('email'),
	verification: text('verification', { enum: VERIFICATIONS }),
	detail: text('detail'),
	costUsd: doublePrecision('cost_usd').notNull().default(0),
	credits: integer('credits').notNull().default(0),
	/** Apify run id. A run that started may have charged, so it is never run again. */
	runId: text('run_id'),
	createdAt: createdAt()
});

/** draft and rejected live on Check emails; the rest are Track replies columns, moved by hand. */
export const EMAIL_STATUSES = [
	'draft',
	'rejected',
	'sent',
	'replied',
	'interview',
	'closed',
	'bounced'
] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];

export const emails = pgTable('emails', {
	id: serial('id').primaryKey(),
	contactId: integer('contact_id')
		.notNull()
		.references(() => contacts.id, { onDelete: 'cascade' }),
	type: text('type', { enum: ['first', 'follow_up'] })
		.notNull()
		.default('first'),
	/** email goes through Gmail; linkedin is a short note for people with no email. */
	channel: text('channel', { enum: ['email', 'linkedin'] })
		.notNull()
		.default('email'),
	subject: text('subject').notNull(),
	opening: text('opening').notNull(),
	/** The exact text the user said they sent. Empty until then. */
	body: text('body').notNull().default(''),
	toAddress: text('to_address'),
	/** fact id -> the words of the opening that rest on it. */
	factQuotes: jsonb('fact_quotes').$type<Record<string, string>>().notNull().default({}),
	openingModel: text('opening_model'),
	/** The AI's versions of the opening, so the user can pick one on Check emails. */
	openingVersions: jsonb('opening_versions')
		.$type<{ angle: string; opening: string; factQuotes: Record<string, string> }[]>()
		.notNull()
		.default([]),
	status: text('status', { enum: EMAIL_STATUSES }).notNull().default('draft'),
	sentAt: timestamp('sent_at', { withTimezone: true }),
	repliedAt: timestamp('replied_at', { withTimezone: true }),
	createdAt: createdAt()
});

export const creditUsage = pgTable('credit_usage', {
	id: serial('id').primaryKey(),
	provider: text('provider').notNull(),
	action: text('action').notNull(),
	credits: integer('credits').notNull(),
	date: timestamp('date', { withTimezone: true }).notNull().defaultNow()
});

export const doNotContact = pgTable('do_not_contact', {
	id: serial('id').primaryKey(),
	/** An email address or a bare domain. */
	value: text('value').notNull().unique(),
	reason: text('reason').notNull(),
	date: timestamp('date', { withTimezone: true }).notNull().defaultNow()
});

export const settings = pgTable('settings', {
	// Single row: the app has one user.
	id: integer('id').primaryKey().default(1),
	subjectTemplate: text('subject_template').notNull(),
	bodyTemplate: text('body_template').notNull(),
	skillsSummary: text('skills_summary').notNull().default(''),
	resumeFileName: text('resume_file_name'),
	dailyLimit: integer('daily_limit').notNull().default(10),
	linkedinTemplate: text('linkedin_template')
		.notNull()
		.default(
			'Hi {first_name}, {opening} I am looking for an AI or full-stack internship. Open to a short chat?'
		),
	/** Finder names switched off in Settings. */
	disabledFinders: jsonb('disabled_finders').$type<string[]>().notNull().default([]),
	lastFeedCheckAt: timestamp('last_feed_check_at', { withTimezone: true })
});

export const aiCache = pgTable('ai_cache', {
	key: text('key').primaryKey(),
	result: jsonb('result').notNull(),
	model: text('model').notNull(),
	createdAt: createdAt()
});

/** Feed articles already read, so a re-check every 6 hours never asks the AI about them again. */
export const feedItems = pgTable('feed_items', {
	url: text('url').primaryKey(),
	feed: text('feed').notNull(),
	/** queued: waiting for the AI; funding: a deal was saved; skipped: not an early round; failed: 3 tries. */
	outcome: text('outcome', { enum: ['queued', 'funding', 'skipped', 'failed'] }).notNull(),
	title: text('title').notNull().default(''),
	publishedAt: timestamp('published_at', { withTimezone: true }),
	/** The feed's own article HTML, kept so the queue survives a restart. */
	body: text('body').notNull().default(''),
	tries: integer('tries').notNull().default(0),
	error: text('error'),
	processedAt: timestamp('processed_at', { withTimezone: true }),
	seenAt: createdAt()
});
