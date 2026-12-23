import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { researchStartup } from '#lib/server/research/index.js';
import type { RequestHandler } from './$types';

const input = z.object({
	website: z.string().trim().min(1, 'Paste the startup’s website.').max(500),
	articleUrl: z.string().trim().max(1000).optional(),
	pasted: z.record(z.string().max(2000), z.string().max(50_000)).optional()
});

/** Adds a startup and streams each research step as one JSON line. */
export const POST: RequestHandler = async ({ request }) => {
	const parsed = input.safeParse(await request.json().catch(() => null));
	if (!parsed.success)
		return json({ message: parsed.error.issues[0]?.message ?? 'Bad request.' }, { status: 400 });

	const events = researchStartup(parsed.data);
	const encoder = new TextEncoder();
	const stream = new ReadableStream<Uint8Array>({
		async pull(controller) {
			try {
				const { value, done } = await events.next();
				if (done) controller.close();
				else controller.enqueue(encoder.encode(JSON.stringify(value) + '\n'));
			} catch (e) {
				const message = e instanceof Error ? e.message : 'Research failed.';
				controller.enqueue(encoder.encode(JSON.stringify({ type: 'error', message }) + '\n'));
				controller.close();
			}
		},
		async cancel() {
			await events.return(undefined);
		}
	});
	return new Response(stream, {
		headers: { 'content-type': 'application/x-ndjson; charset=utf-8' }
	});
};
