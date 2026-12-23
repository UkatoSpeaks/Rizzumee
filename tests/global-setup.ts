import { execSync } from 'node:child_process';
import postgres from 'postgres';
import { testDatabaseUrl } from './test-db';

/** Creates the test database if needed and applies the migrations to it. */
export default async function globalSetup() {
	const testUrl = new URL(testDatabaseUrl());
	const name = testUrl.pathname.slice(1);
	const admin = new URL(testUrl);
	admin.pathname = '/postgres';
	const sql = postgres(admin.href, { max: 1, onnotice: () => {} });
	const [exists] = await sql`select 1 from pg_database where datname = ${name}`;
	if (!exists) await sql.unsafe(`create database "${name.replace(/"/g, '')}"`);
	await sql.end();
	execSync('pnpm db:migrate', {
		stdio: 'ignore',
		env: { ...process.env, DATABASE_URL: testUrl.href }
	});
}
