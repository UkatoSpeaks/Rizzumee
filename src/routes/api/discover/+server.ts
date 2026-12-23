import { json } from '@sveltejs/kit';
import { findNewStartups } from '#lib/server/funding/index.js';
import type { RequestHandler } from './$types';

/** "Find new startups": checks the feeds now. Research of the best ones continues in the background. */
export const POST: RequestHandler = async () => {
	try {
		return json(await findNewStartups());
	} catch (e) {
		return json({ message: e instanceof Error ? e.message : 'The check failed.' }, { status: 409 });
	}
};
