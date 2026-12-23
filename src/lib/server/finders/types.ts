// Every email finder has the same shape, so any one can be switched off or replaced.
import type { Verification } from '#lib/server/db/schema.js';

export interface FinderInput {
	fullName: string;
	domain: string;
	/** Work addresses printed on the startup's own pages (read during research). */
	siteEmails: readonly string[];
}

/** What one finder answered, and what it cost. */
export type FinderResult =
	| {
			status: 'found';
			email: string;
			verification: Exclude<Verification, 'unknown'>;
			costUsd: number;
			credits: number;
			runId?: string | null;
			detail?: string;
	  }
	| {
			status: 'not_found';
			costUsd: number;
			credits: number;
			runId?: string | null;
			detail?: string;
	  };

export interface EmailFinder {
	/** Stable id, stored with each lookup: site, skrapp, loice, pnda. */
	name: string;
	/** Shown to the user: "Skrapp", "Apify (loice/email-finder)". */
	label: string;
	isConfigured(): boolean;
	find(input: FinderInput): Promise<FinderResult>;
}

/** A finder failed. An Apify run that started is named, since it may have charged. */
export class FinderError extends Error {
	constructor(
		message: string,
		readonly runId: string | null = null,
		readonly costUsd = 0,
		readonly credits = 0
	) {
		super(message);
	}
}

/** "Asha Rao Kulkarni" -> first "Asha", last "Rao Kulkarni". */
export function splitName(fullName: string): { first: string; last: string } {
	const [first = '', ...rest] = fullName.trim().split(/\s+/);
	return { first, last: rest.join(' ') };
}

/** Error text from a provider, with the secret removed and kept short. */
export function cleanError(raw: string, secret: string | undefined): string {
	const text = secret ? raw.split(secret).join('[key]') : raw;
	return text.replace(/\s+/g, ' ').trim().slice(0, 300);
}
