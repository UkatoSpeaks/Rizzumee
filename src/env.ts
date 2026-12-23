import { defineEnvVars } from '@sveltejs/kit/env';

// Every key is optional so the app starts without it; Settings shows "Not connected" instead.
const optional = (description: string) => ({
	description,
	schema: (value: string | undefined) => value || undefined
});

export const variables = defineEnvVars({
	DATABASE_URL: { description: 'The database connection string.' },
	GEMINI_API_KEY: optional('Gemini API key.'),
	GEMINI_FAST_MODEL: optional('Gemini model for extraction, e.g. a Flash-Lite model.'),
	GEMINI_WRITING_MODEL: optional('Gemini model for writing openings, e.g. a Flash model.'),
	GROQ_API_KEY: optional('Groq API key, the backup AI.'),
	GROQ_MODEL: optional('Groq model id.'),
	SKRAPP_API_KEY: optional('Skrapp API key (free plan).'),
	APIFY_TOKEN: optional('Apify API token (free plan).'),
	AUTO_DISCOVER: {
		description: 'Anything but "false" checks the funding feeds when the app opens.',
		// Browser tests set it to false so they never read real feeds.
		schema: (value: string | undefined) => value?.trim().toLowerCase() !== 'false'
	}
});
