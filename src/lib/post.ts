// One JSON POST for the screens: returns the answer, or throws the server's message in words.
export async function post(url: string, body: unknown): Promise<Record<string, unknown>> {
	let res: Response;
	try {
		res = await fetch(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
	} catch {
		throw new Error('Could not reach the app. Check that it is running.');
	}
	const out = ((await res.json().catch(() => null)) ?? {}) as Record<string, unknown>;
	if (!res.ok)
		throw new Error(
			typeof out.message === 'string' ? out.message : `The app answered ${res.status}.`
		);
	return out;
}

export const errorText = (e: unknown, fallback: string) =>
	e instanceof Error ? e.message : fallback;
