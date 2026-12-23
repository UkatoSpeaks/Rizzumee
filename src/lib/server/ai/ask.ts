// Asks for JSON, validates it with Zod, retries once, falls back to the backup on a rate limit.
import { createHash } from 'node:crypto';
import type { z } from 'zod';
import { DailyLimitError, LimitError } from './limits';
import { ProviderError, RateLimitError, type Provider } from './providers';

export class AiError extends Error {
	constructor(
		message: string,
		/** Every provider is out of free requests for today: retrying before tomorrow is pointless. */
		readonly dailyLimit = false
	) {
		super(message);
	}
}

export interface AiCache {
	get(key: string): Promise<{ result: unknown; model: string } | null>;
	set(key: string, result: unknown, model: string): Promise<void>;
}

export interface AiResult<T> {
	data: T;
	/** Which provider and model wrote it. */
	model: string;
	cached: boolean;
	/** Real requests sent, retries included. 0 for a cache hit. */
	requests: number;
	/** Why earlier models were passed over, when the backup wrote it. Never hidden. */
	fallback: string | null;
}

export interface Prompt {
	/** Names the job in the cache key, so two jobs never share an answer. */
	job: string;
	system: string;
	user: string;
}

function parseJson(text: string): unknown {
	// Some models wrap JSON in a code fence even in JSON mode.
	const cleaned = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
	return JSON.parse(cleaned);
}

export function cacheKey(p: Prompt): string {
	return createHash('sha256').update(`${p.job}\n${p.system}\n${p.user}`).digest('hex');
}

/**
 * Tries each configured provider in order. A rate limit or outage moves on to the next one.
 * Invalid output gets one retry on the same provider, then an error the user can see.
 */
export async function askJson<S extends z.ZodType>(
	providers: Provider[],
	prompt: Prompt,
	schema: S,
	opts: { cache?: AiCache; useCache?: boolean } = {}
): Promise<AiResult<z.infer<S>>> {
	const key = cacheKey(prompt);
	if (opts.cache && opts.useCache !== false) {
		const hit = await opts.cache.get(key);
		const parsed = hit ? schema.safeParse(hit.result) : null;
		if (hit && parsed?.success)
			return { data: parsed.data, model: hit.model, cached: true, requests: 0, fallback: null };
	}

	const ready = providers.filter((p) => p.isConfigured());
	if (ready.length === 0)
		throw new AiError('No AI is connected. Add a Gemini or Groq key in .env.');

	// Every model's problem is kept, so a working backup never hides why the main model failed.
	const problems: string[] = [];
	let requests = 0;
	let allDaily = true;
	for (const provider of ready) {
		let tryBackup = false;
		let problem = '';
		for (let attempt = 0; attempt < 2; attempt++) {
			let text: string;
			// The retry says what was wrong, so the model does not repeat the same answer.
			const user =
				attempt === 0
					? prompt.user
					: `${prompt.user}\n\nYour last answer was rejected: ${problem}. Fix that.`;
			try {
				requests++;
				text = await provider.complete(prompt.system, user);
			} catch (e) {
				if (e instanceof LimitError || e instanceof RateLimitError || e instanceof ProviderError) {
					if (e instanceof LimitError) requests--; // stopped by our own limiter: nothing was sent
					if (!(e instanceof DailyLimitError)) allDaily = false;
					problem = `${provider.id}: ${e.message}`;
					tryBackup = true;
					break;
				}
				throw e;
			}
			let json: unknown;
			try {
				json = parseJson(text);
			} catch {
				problem = `${provider.id} did not return JSON`;
				continue;
			}
			const parsed = schema.safeParse(json);
			if (parsed.success) {
				await opts.cache?.set(key, parsed.data, provider.id);
				const fallback = problems.length ? problems.join('; ') : null;
				if (fallback) console.warn(`[ai] used ${provider.id} because ${fallback}`);
				return { data: parsed.data, model: provider.id, cached: false, requests, fallback };
			}
			problem = `${provider.id} returned output that failed checks: ${parsed.error.issues
				.slice(0, 2)
				.map((i) => i.message)
				.join('; ')}`;
		}
		if (!tryBackup) allDaily = false;
		problems.push(problem);
		// Invalid output twice is a real error, not something the backup should paper over.
		if (!tryBackup) break;
	}
	throw new AiError(`The AI answer could not be used. ${problems.join('; ')}`, allDaily);
}
