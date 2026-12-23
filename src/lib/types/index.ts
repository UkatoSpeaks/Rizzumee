// Shapes the pages receive from the server. Timestamps are UTC ISO strings.

export interface ScoreReason {
	text: string;
	/** null means the information was missing: shown as unknown, not as a miss. */
	fits: boolean | null;
}

/** new waits on Pick startups; kept is being drafted; needs_fact had only trivia or no fact. */
export type StartupStatus = 'new' | 'kept' | 'skipped' | 'drafted' | 'needs_fact';

export interface Startup {
	id: string;
	name: string;
	/** Null until the website is confirmed: the page shows "Add website". */
	domain: string | null;
	linkedinUrl: string | null;
	description: string;
	/** "Seed", "Series A", ... or null when the pages did not say. */
	round: string | null;
	amountUsd: number | null;
	/** The amount as the article wrote it, when not in US dollars ("Rs 75 Cr"). */
	amountText: string | null;
	fundedAt: string | null;
	location: string | null;
	score: number;
	reasons: ScoreReason[];
	sourceName: string;
	sourceUrl: string | null;
	status: StartupStatus;
	decidedAt: string | null;
	/** When research ran (or was tried); null means only the funding article is known. */
	researchedAt: string | null;
	/** Why research or drafting failed. */
	lastError: string | null;
	/** A site that names the company but nothing else matched: "Is this them?". */
	websiteGuess?: { domain: string; title: string; url: string } | null;
	/** True once the automatic website search has run. */
	websiteChecked?: boolean;
	/** Step 2 on the startup page: the person chosen to write to. */
	chosenContactId: number | null;
	/** Step 3: the confirmed role, filling {role}. Null until confirmed. */
	pitchRole: string | null;
	/** Step 3: the {useful_point} sentence and its source. Null leaves the line out. */
	usefulPoint: UsefulPoint | null;
	isSample: boolean;
}

export interface UsefulPoint {
	text: string;
	factId: number | null;
	sourceUrl: string | null;
	sourceName: string | null;
}

export type Decision = 'kept' | 'skipped';

/** A fact the user pastes for a startup that only had background facts. */
export interface PastedFact {
	text: string;
	sourceUrl: string;
	kind: 'funding' | 'product' | 'hiring' | 'technical' | 'customer';
}

export interface Fact {
	id: number;
	text: string;
	sourceUrl: string;
	/** Where the fact was read, in words ("Careers page"). */
	sourceName: string;
	/** The exact words of the AI opening that rest on this fact (highlighted in the editor); null if unused. */
	quote: string | null;
}

export type VerificationLabel = 'verified' | 'unverified' | 'catch_all';

export interface Contact {
	name: string;
	role: string;
	/** Empty when no email was found: the user types it. */
	email: string;
	verified: boolean;
	verification: VerificationLabel;
	/** Their profile from the startup's site or the article, else a LinkedIn search. */
	linkedinUrl: string;
	/** How the person or address was found. */
	emailSource: string;
}

export interface Draft {
	id: string;
	startupId: string;
	/** The person this draft is to; switching person on Check emails moves the draft. */
	contactId: number;
	/** For the Contact section: website, company LinkedIn, and everyone saved at this company. */
	startup: Startup;
	people: Person[];
	company: string;
	isSample: boolean;
	type: 'first' | 'follow_up';
	channel: 'email' | 'linkedin';
	/** People at this startup already written to, for the "second person" warning. */
	othersContacted: string[];
	contact: Contact;
	subject: string;
	opening: string;
	/** Fills {role} and {useful_point} in the body; chosen on the startup page. */
	role: string;
	usefulPoint: string;
	/** Which AI wrote the opening ("gemini:..."); absent for sample drafts. */
	model?: string | null;
	facts: Fact[];
	/** The AI's versions to choose from: fact id -> the words resting on it. Empty for sample drafts. */
	versions?: OpeningVersion[];
}

export interface OpeningVersion {
	angle: string;
	opening: string;
	factQuotes: Record<string, string>;
}

export interface Settings {
	dailyLimit: number;
	subjectTemplate: string;
	bodyTemplate: string;
	linkedinTemplate: string;
	skillsSummary: string;
	resumeFileName: string | null;
	disabledFinders: string[];
}

export interface Person {
	id: number;
	name: string;
	role: string;
	/** Only from the startup's site or the article; LinkedIn itself is never read. */
	linkedinUrl: string | null;
	/** LinkedIn people search for "Find on LinkedIn". */
	linkedinSearch: string;
	isFounder: boolean;
	source: 'article' | 'site' | 'manual';
	/** Null until revealed or typed. */
	email: string | null;
	emailSource: string | null;
	verification: VerificationLabel;
	revealStatus: 'hidden' | 'searching' | 'found' | 'not_found';
	revealError: string | null;
	draft: { status: string; channel: 'email' | 'linkedin' } | null;
}

export interface StartupDetail {
	startup: Startup;
	facts: (Fact & { kind: string })[];
	people: Person[];
}

export type TrackStatus = 'sent' | 'replied' | 'interview' | 'closed' | 'bounced';

export interface Card {
	id: string;
	startupId: string;
	company: string;
	name: string;
	role: string;
	channel: 'email' | 'linkedin';
	type: 'first' | 'follow_up';
	subject: string;
	to: string | null;
	status: TrackStatus;
	sentAt: string | null;
	/** Sent 5+ days ago, no reply and no follow-up yet: ask "Any reply?". */
	followUpDue: boolean;
}

export interface Stats {
	sent: number;
	replies: number;
	/** Percent, or null before anything is sent. */
	replyRate: number | null;
	interviews: number;
	bounces: number;
}
