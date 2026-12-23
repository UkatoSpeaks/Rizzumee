import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { RevealError, revealEmail } from '#lib/server/finders/index.js';
import { PipelineError, setEmailByHand, writeDraft } from '#lib/server/pipeline/draft.js';
import { setPersonLinkedin } from '#lib/server/pipeline/steps.js';
import type { RequestHandler } from './$types';

const input = z.discriminatedUnion('action', [
	z.object({ action: z.literal('reveal'), confirm: z.boolean() }),
	z.object({ action: z.literal('draft'), channel: z.enum(['email', 'linkedin']) }),
	z.object({ action: z.literal('set_linkedin'), url: z.string().trim().min(1).max(500) }),
	z.object({
		action: z.literal('set_email'),
		email: z.email('Type a valid email address.').trim().toLowerCase()
	})
]);

/** Reveal email, add an email or a LinkedIn link by hand, or write a draft to this person. */
export const POST: RequestHandler = async ({ params, request }) => {
	const id = Number(params.id);
	const parsed = input.safeParse(await request.json().catch(() => null));
	if (!Number.isInteger(id)) return json({ message: 'Bad request.' }, { status: 400 });
	if (!parsed.success)
		return json({ message: parsed.error.issues[0]?.message ?? 'Bad request.' }, { status: 400 });
	const body = parsed.data;
	try {
		if (body.action === 'reveal') return json(await revealEmail(id, body.confirm));
		if (body.action === 'set_linkedin') {
			await setPersonLinkedin(id, body.url);
			return json({ ok: true });
		}
		if (body.action === 'set_email') {
			await setEmailByHand(id, body.email);
			return json({ ok: true });
		}
		const draft = await writeDraft(id, body.channel);
		if (draft.status === 'failed') return json({ message: draft.error }, { status: 409 });
		return json(draft);
	} catch (e) {
		if (e instanceof RevealError || e instanceof PipelineError)
			return json({ message: e.message }, { status: 409 });
		throw e;
	}
};
