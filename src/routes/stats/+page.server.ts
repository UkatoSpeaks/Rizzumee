import { aiUsageToday } from '#lib/server/ai/index.js';
import { emailStats } from '#lib/server/db/queries.js';
import { budgetLines } from '#lib/server/finders/index.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	try {
		const [stats, budget, ai] = await Promise.all([emailStats(), budgetLines(), aiUsageToday()]);
		return { stats, budget, ai, loadError: false };
	} catch (e) {
		console.error('Stats did not load:', e instanceof Error ? e.message : e);
		return { stats: null, budget: [], ai: [], loadError: true };
	}
};
