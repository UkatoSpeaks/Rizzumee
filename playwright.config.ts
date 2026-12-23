import { defineConfig } from '@playwright/test';
import { testDatabaseUrl } from './tests/test-db';

export default defineConfig({
	webServer: {
		command: 'pnpm run build && pnpm run preview',
		port: 4173,
		// Browser tests never call a real AI, finder or feed (AGENTS.md 8),
		// and never touch the real database.
		env: {
			GEMINI_API_KEY: '',
			GROQ_API_KEY: '',
			SKRAPP_API_KEY: '',
			APIFY_TOKEN: '',
			AUTO_DISCOVER: 'false',
			DATABASE_URL: testDatabaseUrl()
		},
		reuseExistingServer: false
	},
	globalSetup: './tests/global-setup.ts',
	testDir: 'tests',
	testMatch: '**/*.e2e.{ts,js}',
	// The tests share one database, so they run one at a time.
	workers: 1
});
