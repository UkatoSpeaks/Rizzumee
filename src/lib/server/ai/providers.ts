// Gemini and Groq over plain REST, so no SDK is needed. Only lib/server/ai talks to them.
import { estimateTokens, parseDuration, type createLimiter, type Pace } from './limits';

export class RateLimitError extends Error {}
/** The provider failed in a way the backup might not: network, 5xx, bad key, bad request. */
export class ProviderError extends Error {
	constructor(
		message: string,
		/** The HTTP status, when the provider answered at all. */
		readonly status: number | null = null
	) {
		super(message);
	}
}

/** Gemini's "high demand" answer is worth waiting out in the background before trying Groq. */
export interface BusyRetry extends Pace {
	delaysMs: readonly number[];
}

export interface Provider {
	/** "gemini:<model>" or "groq:<model>", recorded with every result. */
	id: string;
	isConfigured(): boolean;
	complete(system: string, user: string): Promise<string>;
}

const TIMEOUT_MS = 60_000;

/** The provider's own error message, so a failure is never hidden behind a bare status code. */
async function errorMessage(res: Response, secret: string | undefined): Promise<string> {
	const body = (await res.json().catch(() => null)) as { error?: { message?: unknown } } | null;
	const raw = typeof body?.error?.message === 'string' ? body.error.message : '';
	// Error text should never hold the key, but make sure it cannot leak into logs or the UI.
	const msg = (secret ? raw.split(secret).join('[key]') : raw).replace(/\s+/g, ' ').slice(0, 300);
	return msg ? `${res.status}: ${msg}` : `answered ${res.status}`;
}

async function post(
	url: string,
	headers: Record<string, string>,
	body: unknown,
	secret: string | undefined,
	timeoutMs = TIMEOUT_MS,
	/** Sees every answer's headers, 429s included, so rate-limit counts stay current. */
	onHeaders?: (h: Headers) => void
): Promise<unknown> {
	let res: Response;
	try {
		res = await fetch(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(timeoutMs)
		});
	} catch {
		throw new ProviderError(`did not answer within ${timeoutMs / 1000}s`);
	}
	onHeaders?.(res.headers);
	if (res.status === 429) {
		const retry = res.headers.get('retry-after');
		throw new RateLimitError(
			`rate limited (${await errorMessage(res, secret)})${retry ? `, retry after ${retry}s` : ''}`
		);
	}
	if (!res.ok) throw new ProviderError(await errorMessage(res, secret), res.status);
	return res.json();
}

function logRequest(id: string) {
	// One line per real request, never the prompt or the key, so usage can be counted.
	console.info(`[ai] request to ${id}`);
}

export function gemini(
	apiKey: string | undefined,
	model: string | undefined,
	/** For thinking models. "low" keeps Flash at about 5s instead of 20-30s for a short opening. */
	thinkingLevel?: 'low' | 'medium' | 'high',
	/** A slow answer counts as a failure, so the next model gets its turn. */
	timeoutMs = TIMEOUT_MS,
	limiter?: ReturnType<typeof createLimiter>,
	busy?: BusyRetry
): Provider {
	const id = `gemini:${model ?? 'unset'}`;
	async function geminiOnce(system: string, user: string): Promise<string> {
		// Throws LimitError before sending when the free daily cap would be passed.
		await limiter?.reserve(estimateTokens(system + user));
		logRequest(id);
		// Docs: https://ai.google.dev/gemini-api/docs/structured-output (generateContent, REST).
		// responseMimeType was checked against the live API on 2026-12-23.
		const data = (await post(
			`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model ?? '')}:generateContent`,
			{ 'x-goog-api-key': apiKey ?? '' },
			{
				systemInstruction: { parts: [{ text: system }] },
				contents: [{ role: 'user', parts: [{ text: user }] }],
				generationConfig: {
					responseMimeType: 'application/json',
					temperature: 0.4,
					// Docs: https://ai.google.dev/gemini-api/docs/thinking ; field checked against the live API.
					...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {})
				}
			},
			apiKey,
			timeoutMs
		)) as {
			candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
		};
		// Thinking models can return thought parts; only the answer parts are the JSON.
		const text =
			data.candidates?.[0]?.content?.parts
				?.filter((p) => !p.thought)
				.map((p) => p.text ?? '')
				.join('') ?? '';
		if (!text) throw new ProviderError('returned an empty answer');
		return text;
	}

	return {
		id,
		isConfigured: () => Boolean(apiKey && model),
		async complete(system, user) {
			for (let attempt = 0; ; attempt++) {
				try {
					return await geminiOnce(system, user);
				} catch (e) {
					const delay = busy?.delaysMs[attempt];
					if (!(e instanceof ProviderError) || e.status !== 503 || delay === undefined) throw e;
					busy?.onWait(`Gemini is busy. Trying again in ${Math.round(delay / 1000)} seconds.`);
					await busy?.sleep(delay);
				}
			}
		}
	};
}

export function groq(
	apiKey: string | undefined,
	model: string | undefined,
	limiter?: ReturnType<typeof createLimiter>,
	maxOutputTokens = 1_500,
	/** Background work waits for the per-minute limit instead of failing. */
	pace?: Pace
): Provider {
	const id = `groq:${model ?? 'unset'}`;
	// Docs: https://console.groq.com/docs/rate-limits ; the -tokens headers are per minute.
	const observe = (h: Headers) => {
		const left = Number(h.get('x-ratelimit-remaining-tokens') ?? NaN);
		limiter?.observe(
			Number.isFinite(left) ? left : null,
			parseDuration(h.get('x-ratelimit-reset-tokens'))
		);
	};
	return {
		id,
		isConfigured: () => Boolean(apiKey && model),
		async complete(system, user) {
			// Throws LimitError before sending when the free plan would be exceeded.
			const slot = await limiter?.reserve(estimateTokens(system + user), pace);
			logRequest(id);
			// Docs: https://console.groq.com/docs/structured-outputs (OpenAI-compatible JSON mode)
			const data = (await post(
				'https://api.groq.com/openai/v1/chat/completions',
				{ authorization: `Bearer ${apiKey ?? ''}` },
				{
					model,
					temperature: 0.4,
					max_completion_tokens: maxOutputTokens,
					// gpt-oss models think before answering; low effort keeps the token count small.
					...(model?.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
					response_format: { type: 'json_object' },
					messages: [
						{ role: 'system', content: system },
						{ role: 'user', content: user }
					]
				},
				apiKey,
				TIMEOUT_MS,
				observe
			)) as {
				choices?: { message?: { content?: string } }[];
				usage?: { total_tokens?: number };
			};
			slot?.settle(data.usage?.total_tokens ?? null);
			const text = data.choices?.[0]?.message?.content ?? '';
			if (!text) throw new ProviderError('returned an empty answer');
			return text;
		}
	};
}
