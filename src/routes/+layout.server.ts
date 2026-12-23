import { navCounts } from '#lib/server/db/queries.js';
import { maybeFindNewStartups } from '#lib/server/funding/index.js';
import type { LayoutServerLoad } from './$types';

// The nav shows counts on every app page. A database outage shows on the page, not as a crash here.
export const load: LayoutServerLoad = async () => {
	try {
		// Checks the feeds in the background when the last check is over 6 hours old.
		await maybeFindNewStartups();
		return { nav: await navCounts() };
	} catch {
		return { nav: null };
	}
};
