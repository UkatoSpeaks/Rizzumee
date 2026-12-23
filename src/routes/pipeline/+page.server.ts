import { trackCards } from '#lib/server/db/queries.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	try {
		return { cards: await trackCards(), loadError: false };
	} catch (e) {
		console.error('Track replies did not load:', e instanceof Error ? e.message : e);
		return { cards: [], loadError: true };
	}
};
