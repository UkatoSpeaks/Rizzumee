import { dev } from '$app/env';
import type { PageLoad } from './$types';

// 'limit' previews the screen with no sends left.
const PREVIEWS = ['loading', 'empty', 'error', 'limit'] as const;
export type Preview = (typeof PREVIEWS)[number] | null;

// ?state= previews the non-happy states while building the UI (same as Today). Production ignores it.
export const load: PageLoad = ({ url }) => {
	const requested = dev ? url.searchParams.get('state') : null;
	const preview: Preview = PREVIEWS.find((p) => p === requested) ?? null;
	return { preview };
};
