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
/** The free requests for the day are used up: waiting minutes will not help. */
export class DailyLimitError extends LimitError {}

/** For background work: wait instead of failing, and say why it is waiting. */
export interface Pace {
	sleep(ms: number): Promise<void>;
	onWait(reason: string): void;
}

/** "7.66s", "2m59.56s" or "1h2m3s" (Groq's reset headers) to milliseconds; null if unreadable. */
export function parseDuration(raw: string | null): number | null {
	const m = raw
		?.trim()
		.match(
			/^(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m(?!s))?(?:(\d+(?:\.\d+)?)s)?(?:(\d+(?:\.\d+)?)ms)?$/
		);
	if (!m || !raw?.trim()) return null;
	const [, h, min, sec, ms] = m.map((x) => (x ? Number(x) : 0));
	return Math.ceil(((h * 60 + min) * 60 + sec) * 1000 + ms);
}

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
	// What the provider itself last said: tokens left this minute and when that window resets.
	let server: { remaining: number; until: number } | null = null;
	const prune = (now: number) => {
		while (recent.length && recent[0].at <= now - MINUTE) recent.shift();
	};

	/** Why a request of `tokens` cannot go now, and how long until it can; null when it can. */
	function minuteBlock(now: number, tokens: number): { reason: string; ms: number } | null {
		if (recent.length >= limits.requestsPerMinute)
			return {
				reason: `${limits.name}'s free limit of ${limits.requestsPerMinute} requests a minute is reached.`,
				ms: recent[0].at + MINUTE - now
			};
		const used = recent.reduce((n, r) => n + r.tokens, 0);
		if (used + tokens > limits.tokensPerMinute) {
			let freed = used;
			const until = recent.find((r) => (freed -= r.tokens) + tokens <= limits.tokensPerMinute);
			return {
				reason: `${limits.name}'s free limit of ${limits.tokensPerMinute} tokens a minute is reached.`,
				ms: Math.max(1, (until?.at ?? now) + MINUTE - now)
			};
		}
		if (server && server.until > now && server.remaining < tokens)
			return {
				reason: `${limits.name} has ${Math.max(0, server.remaining)} of its ${limits.tokensPerMinute} tokens a minute left.`,
				ms: server.until - now
			};
		return null;
	}

	return {
		/** The provider's own count (Groq's rate-limit headers), so our estimate never runs ahead of it. */
		observe(remainingTokens: number | null, resetMs: number | null) {
			if (remainingTokens === null || resetMs === null) return;
			server = { remaining: remainingTokens, until: deps.now() + resetMs };
		},

		/**
		 * Reserves the request, or throws a LimitError naming the limit and when to try again.
		 * With `pace`, a per-minute limit waits instead; the daily limit always throws.
		 */
		async reserve(
			promptTokens: number,
			pace?: Pace
		): Promise<{ settle(actualTokens: number | null): void }> {
			const tokens = promptTokens + limits.maxOutputTokens;
			if (tokens > limits.tokensPerMinute)
				throw new LimitError(
					`This request is about ${tokens} tokens, more than ${limits.name}'s free limit of ${limits.tokensPerMinute} a minute.`
				);
			if ((await deps.requestsToday()) >= limits.requestsPerDay)
				throw new DailyLimitError(
					`${limits.name}'s free limit of ${limits.requestsPerDay} requests a day is reached. Try again tomorrow.`
				);
			for (;;) {
				const now = deps.now();
				prune(now);
				const blocked = minuteBlock(now, tokens);
				if (!blocked) break;
				if (!pace) throw new LimitError(`${blocked.reason} Try again in ${wait(blocked.ms)}.`);
				pace.onWait(`${blocked.reason} Waiting ${wait(blocked.ms)}.`);
				await pace.sleep(blocked.ms);
			}
			const entry = { at: deps.now(), tokens };
			recent.push(entry);
			if (server && server.until > entry.at) server.remaining -= tokens;
			await deps.record();
			return {
				settle(actual) {
					if (actual !== null) entry.tokens = actual;
				}
			};
		}
	};
}
