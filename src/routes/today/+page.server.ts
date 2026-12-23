import { skippedStartups, startupsForToday, yourStartups } from '#lib/server/db/queries.js';
import { discoveryState } from '#lib/server/funding/index.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	try {
		const [startups, saved, skipped, discovery] = await Promise.all([
			startupsForToday(),
			yourStartups(),
			skippedStartups(),
			discoveryState()
		]);
		return { startups, saved, skipped, discovery, loadError: false };
	} catch (e) {
		console.error('Pick startups did not load:', e instanceof Error ? e.message : e);
		return { startups: [], saved: [], skipped: [], discovery: null, loadError: true };
	}
};
