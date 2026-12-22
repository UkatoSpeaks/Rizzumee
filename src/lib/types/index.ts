export type Round = 'Pre-seed' | 'Seed' | 'Series A';

export interface ScoreReason {
	text: string;
	fits: boolean;
}

/** `new` startups wait on Today. `drafted` ones were kept earlier and already have a draft. */
export type StartupStatus = 'new' | 'drafted';

export interface Startup {
	id: string;
	name: string;
	domain: string;
	description: string;
	round: Round;
	/** null when the funding news did not say. */
	amountUsd: number | null;
	/** UTC ISO timestamp. */
	fundedAt: string;
	location: string;
	score: number;
	reasons: ScoreReason[];
	sourceName: string;
	sourceUrl: string;
	status: StartupStatus;
}

export type Decision = 'kept' | 'skipped';

export interface Fact {
	text: string;
	sourceUrl: string;
	/** Where the fact was read, in words ("Careers page"). */
	sourceName: string;
	/** The exact words of the AI opening that rest on this fact (highlighted in the editor); null if unused. */
	quote: string | null;
}

export interface Contact {
	name: string;
	role: string;
	email: string;
	verified: boolean;
	/** How the address was found ("Listed on the team page", "Hunter"). */
	emailSource: string;
}

export interface Draft {
	id: string;
	startupId: string;
	contact: Contact;
	subject: string;
	opening: string;
	facts: Fact[];
	/** shortcut: Phase 1 has no AI calls, so "Rewrite opening" cycles these sample openings. Phase 2 asks Gemini. */
	rewrites: string[];
}

export interface SentEntry {
	draftId: string;
	/** UTC ISO timestamp. */
	sentAt: string;
}

export interface Settings {
	dailyLimit: number;
	dryRun: boolean;
	template: string;
	resumeFileName: string;
}
