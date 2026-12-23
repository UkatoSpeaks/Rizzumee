import { dev } from '$app/env';
import type { PageLoad } from './$types';

// 'limit' previews the screen with no sends left.
const PREVIEWS = ['loading', 'empty', 'error', 'limit'] as const;
export type Preview = (typeof PREVIEWS)[number] | null;

// A real load failure shows the error state. In dev, ?state= previews the non-happy states while building the UI (same as Today). Production ignores it.
export const load: PageLoad = ({ url, data }) => {
	const requested = dev ? url.searchParams.get('state') : null;
	const preview: Preview = data.loadError
		? 'error'
		: (PREVIEWS.find((p) => p === requested) ?? null);
	return { ...data, preview };
};
