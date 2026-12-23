// Keeps Groq and Gemini inside their free plans, so we stop with a clear message instead of a 429.

export interface Limits {
	name: string;
	requestsPerMinute: number;
	requestsPerDay: number;
	tokensPerMinute: number;
	/** Upper bound on one answer, so its token cost is known before sending. */
	maxOutputTokens: number;
}

/** Groq free plan limits, as of December 2026. Change them here if the plan changes. */
export const GROQ_LIMITS: Limits = {
	name: 'Groq',
	requestsPerMinute: 10,
	requestsPerDay: 100,
	tokensPerMinute: 8_000,
	maxOutputTokens: 1_500
};

/**
 * Gemini's free limits are not published in the docs (they show per project in AI Studio), so
 * these stay well under the lowest free figures seen. A real 429 still falls back to Groq.
 */
export const GEMINI_LIMITS: Limits = {
	name: 'Gemini',
	requestsPerMinute: 8,
	requestsPerDay: 200,
	tokensPerMinute: 200_000,
	maxOutputTokens: 4_000
};

export class LimitError extends Error {}

const MINUTE = 60_000;

/** A rough token count: about 4 characters per token for English text. */
export function estimateTokens(text: string): number {
	return Math.ceil(text.length / 4);
}

export interface LimiterDeps {
	now(): number;
	/** Requests in the last 24 hours, kept in the database so a restart does not reset it. */
	requestsToday(): Promise<number>;
	record(): Promise<void>;
}

const wait = (ms: number) => {
	const s = Math.max(1, Math.ceil(ms / 1000));
	return s < 120 ? `${s} seconds` : `${Math.ceil(s / 60)} minutes`;
};

export function createLimiter(limits: Limits, deps: LimiterDeps) {
	const recent: { at: number; tokens: number }[] = [];
	const prune = (now: number) => {
		while (recent.length && recent[0].at <= now - MINUTE) recent.shift();
	};

	return {
		/** Throws a LimitError naming the limit and when to try again, or reserves the request. */
		async reserve(promptTokens: number): Promise<{ settle(actualTokens: number | null): void }> {
			const now = deps.now();
			prune(now);
			const tokens = promptTokens + limits.maxOutputTokens;
			if (tokens > limits.tokensPerMinute)
				throw new LimitError(
					`This request is about ${tokens} tokens, more than ${limits.name}'s free limit of ${limits.tokensPerMinute} a minute.`
				);
			if (recent.length >= limits.requestsPerMinute)
				throw new LimitError(
					`${limits.name}'s free limit of ${limits.requestsPerMinute} requests a minute is reached. Try again in ${wait(recent[0].at + MINUTE - now)}.`
				);
			const used = recent.reduce((n, r) => n + r.tokens, 0);
			if (used + tokens > limits.tokensPerMinute) {
				let freed = used;
				const until = recent.find((r) => (freed -= r.tokens) + tokens <= limits.tokensPerMinute);
				throw new LimitError(
					`${limits.name}'s free limit of ${limits.tokensPerMinute} tokens a minute is reached. Try again in ${wait((until?.at ?? now) + MINUTE - now)}.`
				);
			}
			if ((await deps.requestsToday()) >= limits.requestsPerDay)
				throw new LimitError(
					`${limits.name}'s free limit of ${limits.requestsPerDay} requests a day is reached. Try again tomorrow.`
				);
			const entry = { at: now, tokens };
			recent.push(entry);
			await deps.record();
			return {
				settle(actual) {
					if (actual !== null) entry.tokens = actual;
				}
			};
		}
	};
}
