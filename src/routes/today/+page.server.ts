import { startupsForToday } from '#lib/server/db/queries.js';
import { discoveryState } from '#lib/server/funding/index.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	try {
		const [startups, discovery] = await Promise.all([startupsForToday(), discoveryState()]);
		return { startups, discovery, loadError: false };
	} catch (e) {
		console.error('Pick startups did not load:', e instanceof Error ? e.message : e);
		return { startups: [], discovery: null, loadError: true };
	}
};
