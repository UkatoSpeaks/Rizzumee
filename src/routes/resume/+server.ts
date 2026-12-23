import { error } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import { getSettingsRow } from '#lib/server/db/queries.js';
import { RESUME_PATH } from '#lib/server/resume.js';
import type { RequestHandler } from './$types';

/** "Download resume", to attach by hand in Gmail (a compose link cannot attach files). */
export const GET: RequestHandler = async () => {
	const name = (await getSettingsRow()).resumeFileName;
	const bytes = name ? await readFile(RESUME_PATH).catch(() => null) : null;
	if (!name || !bytes) error(404, 'No resume yet. Add it in Settings.');
	return new Response(bytes, {
		headers: {
			'content-type': 'application/pdf',
			'content-disposition': `attachment; filename="${name.replace(/"/g, '')}"`
		}
	});
};
