// The only door to the AI. Main model first, Groq as backup (AGENTS.md 7), results cached in the DB.
import { and, count, eq, gte } from 'drizzle-orm';
import { config } from '#lib/server/config.js';
import { db } from '#lib/server/db/index.js';
import { aiCache, creditUsage } from '#lib/server/db/schema.js';
import { askJson, type AiCache } from './ask';
import { extractPrompt, type PageForAi } from './prompts/extract';
import { openingPrompt, type FactForAi } from './prompts/opening';
import { fundingPrompt, type ArticleForAi } from './prompts/funding';
import { usefulPrompt } from './prompts/useful';
import { extractionSchema, fundingSchema, openingSchema, usefulSchema } from './schemas';
import { createLimiter, GEMINI_LIMITS, GROQ_LIMITS, type Limits, type Pace } from './limits';
import { gemini, groq } from './providers';

const dbCache: AiCache = {
	async get(key) {
		const [row] = await db.select().from(aiCache).where(eq(aiCache.key, key));
		return row ? { result: row.result, model: row.model } : null;
	},
	async set(key, result, model) {
		await db.insert(aiCache).values({ key, result, model }).onConflictDoNothing();
	}
};

/** One limiter per provider for the whole server; the day count lives in the DB so a restart keeps it. */
const dbLimiter = (provider: string, limits: Limits) =>
	createLimiter(limits, {
		now: () => Date.now(),
		async requestsToday() {
			const [row] = await db
				.select({ n: count() })
				.from(creditUsage)
				.where(
					and(
						eq(creditUsage.provider, provider),
						gte(creditUsage.date, new Date(Date.now() - 86_400_000))
					)
				);
			return row?.n ?? 0;
		},
		async record() {
			await db.insert(creditUsage).values({ provider, action: 'ai_request', credits: 1 });
		}
	});

const groqLimiter = dbLimiter('groq', GROQ_LIMITS);
// Both Gemini models share one key and project, so they share one cap.
const geminiLimiter = dbLimiter('gemini', GEMINI_LIMITS);

const fast = () =>
	gemini(config.gemini.key, config.gemini.fast, undefined, undefined, geminiLimiter);

const WRITING_TIMEOUT_MS = 12_000;

const backup = () =>
	groq(config.groq.key, config.groq.model, groqLimiter, GROQ_LIMITS.maxOutputTokens);

/** Gemini's "high demand" 503s usually pass within minutes, so the background queue waits this long first. */
export const GEMINI_BUSY_DELAYS_MS = [30_000, 60_000, 120_000];

/**
 * Flash-Lite then Groq. With `pace` (background work) a busy Gemini is waited out and Groq's
 * per-minute limit is waited for, instead of failing.
 */
function fastJob(pace?: Pace) {
	return [
		gemini(
			config.gemini.key,
			config.gemini.fast,
			undefined,
			undefined,
			geminiLimiter,
			pace && { ...pace, delaysMs: GEMINI_BUSY_DELAYS_MS }
		),
		groq(config.groq.key, config.groq.model, groqLimiter, GROQ_LIMITS.maxOutputTokens, pace)
	];
}

/** Pages that have not changed hash to the same key, so they are not re-extracted. */
export function extractStartup(pages: PageForAi[], pace?: Pace) {
	return askJson(fastJob(pace), extractPrompt(pages), extractionSchema, { cache: dbCache });
}

/**
 * Funding deals from news articles, with Flash-Lite. Runs in the background, so with `pace` it
 * waits out a busy Gemini and Groq's per-minute limit instead of failing.
 */
export function extractFunding(articles: ArticleForAi[], pace?: Pace) {
	return askJson(fastJob(pace), fundingPrompt(articles), fundingSchema, { cache: dbCache });
}

/**
 * Flash writes, Flash-Lite steps in when Flash is slow or limited, Groq is the last resort.
 * The template is only used to check the opening; it is never sent. A rewrite (avoid set)
 * skips the cache so the user gets a fresh opening.
 */
export function writeOpening(input: {
	company: string;
	facts: FactForAi[];
	skills: string;
	template: string;
	avoid?: string;
}) {
	return askJson(
		[
			gemini(config.gemini.key, config.gemini.writing, 'low', WRITING_TIMEOUT_MS, geminiLimiter),
			fast(),
			backup()
		],
		openingPrompt(input),
		openingSchema({ ...input, factIds: input.facts.map((f) => f.id) }),
		{ cache: dbCache, useCache: !input.avoid }
	);
}

/**
 * {useful_point}: Flash-Lite, then Groq. "Try another" (avoid set) skips the cache so the user
 * gets a different sentence.
 */
export function writeUsefulPoint(input: {
	company: string;
	facts: FactForAi[];
	skills: string;
	avoid?: string;
}) {
	return askJson(
		[fast(), backup()],
		usefulPrompt(input),
		usefulSchema({ ...input, factIds: input.facts.map((f) => f.id) }),
		{ cache: dbCache, useCache: !input.avoid }
	);
}

export { AiError } from './ask';

/** Free daily AI requests used in the last 24 hours, for Stats and Settings. */
export async function aiUsageToday(): Promise<{ name: string; used: number; limit: number }[]> {
	const since = new Date(Date.now() - 86_400_000);
	const used = async (provider: string) => {
		const [row] = await db
			.select({ n: count() })
			.from(creditUsage)
			.where(and(eq(creditUsage.provider, provider), gte(creditUsage.date, since)));
		return row?.n ?? 0;
	};
	return [
		{ name: 'Gemini', used: await used('gemini'), limit: GEMINI_LIMITS.requestsPerDay },
		{ name: 'Groq', used: await used('groq'), limit: GROQ_LIMITS.requestsPerDay }
	];
}
