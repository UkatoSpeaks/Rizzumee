// Optional sample data for practice: `pnpm db:seed` adds it, `pnpm db:seed --remove` takes it out.
// Every sample row has is_sample = true, so real startups are never touched.
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { contacts, emails, facts, startups } from '../src/lib/server/db/schema.ts';
import { drafts, samplePeople, startups as sampleStartups } from '../src/lib/sample-data/index.ts';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set. Run with the .env file present.');
const client = postgres(url, { max: 1 });
const db = drizzle(client);

await db.delete(startups).where(eq(startups.isSample, true));
if (process.argv.includes('--remove')) {
	console.log('Sample data removed.');
} else {
	for (const s of sampleStartups) {
		const [row] = await db
			.insert(startups)
			.values({
				name: s.name,
				nameKey: `sample:${s.id}`,
				domain: s.domain,
				description: s.description,
				location: s.location,
				round: s.round,
				amountUsd: s.amountUsd,
				researchedAt: new Date(),
				fundedAt: s.fundedAt ? new Date(s.fundedAt) : null,
				sourceUrl: s.sourceUrl,
				score: s.score,
				scoreReasons: s.reasons,
				status: s.status,
				decidedAt: s.status === 'new' ? null : new Date(Date.now() - 86_400_000),
				isSample: true
			})
			.returning({ id: startups.id });
		const draft = drafts.find((d) => d.startupId === s.id);
		if (!draft) continue;
		const factQuotes: Record<string, string> = {};
		for (const f of draft.facts) {
			const [fact] = await db
				.insert(facts)
				.values({
					startupId: row.id,
					text: f.text,
					quote: f.text,
					sourceUrl: f.sourceUrl,
					sourceName: f.sourceName,
					// Sample facts stand in for real product facts, so Rewrite works on them.
					kind: 'product'
				})
				.returning({ id: facts.id });
			if (f.quote) factQuotes[String(fact.id)] = f.quote;
		}
		const [contact] = await db
			.insert(contacts)
			.values({
				startupId: row.id,
				name: draft.contact.name,
				role: draft.contact.role,
				email: draft.contact.email,
				emailSource: draft.contact.emailSource,
				verification: draft.contact.verified ? 'verified' : 'unverified',
				revealStatus: 'found',
				isFounder: /founder/i.test(draft.contact.role)
			})
			.returning({ id: contacts.id });
		await db.insert(emails).values({
			contactId: contact.id,
			subject: draft.subject,
			opening: draft.opening,
			factQuotes
		});
		// Someone else at the company, email not looked up yet: for "Get email" and switching person.
		for (const p of samplePeople.filter((x) => x.startupId === s.id))
			await db.insert(contacts).values({
				startupId: row.id,
				name: p.name,
				role: p.role,
				isFounder: /founder/i.test(p.role)
			});
	}
	console.log(
		`Sample data added: ${sampleStartups.length} startups, ${drafts.length} drafts. Remove it with pnpm db:seed --remove.`
	);
}
await client.end();
