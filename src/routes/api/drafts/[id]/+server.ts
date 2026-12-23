import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { AiError } from '#lib/server/ai/index.js';
import {
	createFollowUp,
	markSent,
	moveCard,
	SendError,
	sentInput,
	setRejected
} from '#lib/server/mail/sent.js';
import { TRACK_STATUSES } from '#lib/server/mail/status.js';
import {
	draftToLinkedin,
	PipelineError,
	rewriteOpening,
	switchDraftPerson
} from '#lib/server/pipeline/draft.js';
import type { RequestHandler } from './$types';

const input = z.discriminatedUnion('action', [
	z.object({ action: z.literal('sent'), email: sentInput }),
	z.object({ action: z.literal('reject') }),
	z.object({ action: z.literal('unreject') }),
	z.object({ action: z.literal('rewrite'), current: z.string().max(2000) }),
	z.object({ action: z.literal('move'), to: z.enum(TRACK_STATUSES) }),
	z.object({ action: z.literal('follow_up') }),
	z.object({ action: z.literal('switch_person'), contactId: z.number().int() }),
	z.object({ action: z.literal('use_linkedin') })
]);

export const POST: RequestHandler = async ({ params, request }) => {
	const id = Number(params.id);
	const parsed = input.safeParse(await request.json().catch(() => null));
	if (!Number.isInteger(id)) return json({ message: 'Bad request.' }, { status: 400 });
	if (!parsed.success)
		return json({ message: parsed.error.issues[0]?.message ?? 'Bad request.' }, { status: 400 });
	const body = parsed.data;
	try {
		if (body.action === 'sent') await markSent(id, body.email);
		else if (body.action === 'rewrite') return json(await rewriteOpening(id, body.current));
		else if (body.action === 'move') await moveCard(id, body.to);
		else if (body.action === 'follow_up') return json({ id: await createFollowUp(id) });
		else if (body.action === 'switch_person') await switchDraftPerson(id, body.contactId);
		else if (body.action === 'use_linkedin') await draftToLinkedin(id);
		else await setRejected(id, body.action === 'reject');
		return json({ ok: true });
	} catch (e) {
		if (e instanceof SendError)
			return json({ message: e.message, confirm: e.confirm }, { status: 409 });
		if (e instanceof PipelineError || e instanceof AiError)
			return json({ message: e.message }, { status: 409 });
		throw e;
	}
};
