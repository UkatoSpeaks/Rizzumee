import { existsSync } from 'node:fs';

/** Browser tests use their own database next to the real one, so they never touch real data. */
export function testDatabaseUrl(): string {
	if (!process.env.DATABASE_URL && existsSync('.env')) process.loadEnvFile('.env');
	const url = new URL(process.env.DATABASE_URL ?? '');
	url.pathname = `${url.pathname.replace(/_test$/, '')}_test`;
	return url.href;
}
