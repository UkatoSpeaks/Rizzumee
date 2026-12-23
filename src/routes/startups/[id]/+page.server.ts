import { error } from '@sveltejs/kit';
import { startupPage } from '#lib/server/db/queries.js';
import { budgetLines } from '#lib/server/finders/index.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id)) error(404, 'No such startup.');
	try {
		const [detail, budget] = await Promise.all([startupPage(id), budgetLines()]);
		if (!detail) error(404, 'No such startup.');
		return { detail, budget, loadError: false };
	} catch (e) {
		if (e && typeof e === 'object' && 'status' in e) throw e;
		console.error('Startup page did not load:', e instanceof Error ? e.message : e);
		return { detail: null, budget: [], loadError: true };
	}
};
