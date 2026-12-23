// Reads .env once. Keys never leave the server: only yes/no connection flags go to the browser.
import * as env from '$app/env/private';

export const config = {
	autoDiscover: env.AUTO_DISCOVER !== false,
	gemini: {
		key: env.GEMINI_API_KEY,
		fast: env.GEMINI_FAST_MODEL,
		writing: env.GEMINI_WRITING_MODEL
	},
	groq: { key: env.GROQ_API_KEY, model: env.GROQ_MODEL },
	skrappKey: env.SKRAPP_API_KEY,
	apifyToken: env.APIFY_TOKEN
};

export interface Connection {
	name: string;
	connected: boolean;
	/** What is missing, by variable name only. */
	missing: string[];
}

const check = (name: string, vars: Record<string, string | undefined>): Connection => ({
	name,
	connected: Object.values(vars).every(Boolean),
	missing: Object.entries(vars)
		.filter(([, v]) => !v)
		.map(([k]) => k)
});

export function connections(): Connection[] {
	return [
		check('Gemini', {
			GEMINI_API_KEY: env.GEMINI_API_KEY,
			GEMINI_FAST_MODEL: env.GEMINI_FAST_MODEL,
			GEMINI_WRITING_MODEL: env.GEMINI_WRITING_MODEL
		}),
		check('Groq', { GROQ_API_KEY: env.GROQ_API_KEY, GROQ_MODEL: env.GROQ_MODEL }),
		check('Skrapp', { SKRAPP_API_KEY: env.SKRAPP_API_KEY }),
		check('Apify', { APIFY_TOKEN: env.APIFY_TOKEN })
	];
}
