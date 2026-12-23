// Wires research to the real fetcher, AI and database.
import { eq } from 'drizzle-orm';
import { extractStartup } from '#lib/server/ai/index.js';
import type { Pace } from '#lib/server/ai/limits.js';
import { db } from '#lib/server/db/index.js';
import { startups } from '#lib/server/db/schema.js';
import {
	findStartupByDomain,
	insertResearchedStartup,
	updateResearchedStartup
} from '#lib/server/db/queries.js';
import { createFetcher } from './fetch';
import { research, type ResearchEvent, type ResearchInput } from './run';

/** A startup the user pasted: researched and added. */
export function researchStartup(input: ResearchInput) {
	const fetcher = createFetcher();
	return research(input, {
		getPage: (url) => fetcher.getPage(url),
		extract: extractStartup,
		findByDomain: findStartupByDomain,
		save: insertResearchedStartup,
		now: () => new Date()
	});
}

/**
 * Researches a startup already in the list (found by a feed, or its website just added).
 * Counts as an attempt even when it fails, so the daily limit of 8 holds; the error is saved.
 */
export async function researchExisting(id: number, pace?: Pace): Promise<ResearchEvent | null> {
	const [s] = await db.select().from(startups).where(eq(startups.id, id));
	if (!s?.domain) throw new Error('Add the startup’s website first.');
	await db.update(startups).set({ researchedAt: new Date() }).where(eq(startups.id, id));
	const fetcher = createFetcher();
	let last: ResearchEvent | null = null;
	for await (const e of research(
		// Pages that cannot be read are skipped here: nobody is watching to paste their text.
		{ website: s.domain, articleUrl: s.sourceUrl ?? undefined, skipUnreadable: true },
		{
			getPage: (url) => fetcher.getPage(url),
			extract: (pages) => extractStartup(pages, pace),
			findByDomain: () => Promise.resolve(null),
			save: (r) => updateResearchedStartup(id, r),
			now: () => new Date()
		}
	))
		last = e;
	if (last?.type === 'error' || last?.type === 'unreadable')
		await db
			.update(startups)
			.set({
				lastError:
					last.type === 'error' ? last.message : 'The site could not be read. Try again later.'
			})
			.where(eq(startups.id, id));
	return last;
}
