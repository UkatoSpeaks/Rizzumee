import { draftsWaiting, getSettings } from '#lib/server/db/queries.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	try {
		const [drafts, settings] = await Promise.all([draftsWaiting(), getSettings()]);
		return { drafts, settings, loadError: false };
	} catch (e) {
		console.error('Check emails did not load:', e instanceof Error ? e.message : e);
		return { drafts: [], settings: null, loadError: true };
	}
};
