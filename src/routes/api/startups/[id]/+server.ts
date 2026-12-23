import { json } from '@sveltejs/kit';
import { z } from 'zod';
import {
	addFact,
	addPerson,
	decide,
	PipelineError,
	rejectWebsiteGuess,
	setWebsite,
	undoDecision
} from '#lib/server/pipeline/draft.js';
import { researchExisting } from '#lib/server/research/index.js';
import type { RequestHandler } from './$types';

const input = z.discriminatedUnion('action', [
	z.object({ action: z.enum(['keep', 'skip', 'undo', 'research', 'reject_website']) }),
	z.object({
		action: z.literal('add_fact'),
		text: z.string().trim().min(10, 'Write the fact in a sentence.').max(300),
		sourceUrl: z.string().trim().min(1, 'Add the link the fact comes from.').max(1000),
		kind: z.enum(['funding', 'product', 'hiring', 'technical', 'customer'])
	}),
	z.object({
		action: z.literal('set_website'),
		website: z.string().trim().min(1, 'Type the website.').max(500)
	}),
	z.object({
		action: z.literal('add_person'),
		name: z.string().trim().min(3, 'Type the person’s full name.').max(120),
		role: z.string().trim().max(120),
		linkedinUrl: z.string().trim().max(500)
	})
]);

/** Keep, Skip, Undo, research, "No" to a suggested website, a pasted fact, a website or a person added by hand. */
export const POST: RequestHandler = async ({ params, request }) => {
	const id = Number(params.id);
	const parsed = input.safeParse(await request.json().catch(() => null));
	if (!Number.isInteger(id)) return json({ message: 'Bad request.' }, { status: 400 });
	if (!parsed.success)
		return json({ message: parsed.error.issues[0]?.message ?? 'Bad request.' }, { status: 400 });
	const body = parsed.data;
	try {
		if (body.action === 'add_fact') await addFact(id, body);
		else if (body.action === 'add_person') await addPerson(id, body);
		else if (body.action === 'skip') await decide(id, 'skipped');
		else if (body.action === 'keep') await decide(id, 'kept');
		else if (body.action === 'undo') await undoDecision(id);
		else if (body.action === 'reject_website') await rejectWebsiteGuess(id);
		else {
			if (body.action === 'set_website') await setWebsite(id, body.website);
			const last = await researchExisting(id);
			if (last?.type === 'error') return json({ message: last.message }, { status: 409 });
		}
		return json({ ok: true });
	} catch (e) {
		if (e instanceof PipelineError) return json({ message: e.message }, { status: 409 });
		if (body.action === 'research' || body.action === 'set_website')
			return json(
				{ message: e instanceof Error ? e.message : 'Research failed.' },
				{ status: 409 }
			);
		throw e;
	}
};
