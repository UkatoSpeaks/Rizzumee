import { execSync } from 'node:child_process';
import { testDatabaseUrl } from './test-db';

/** Puts the sample rows back to their starting state, in the test database only. */
export function resetSampleData() {
	execSync('pnpm db:seed', {
		stdio: 'ignore',
		// Node's --env-file never overrides a variable that is already set.
		env: { ...process.env, DATABASE_URL: testDatabaseUrl() }
	});
}
