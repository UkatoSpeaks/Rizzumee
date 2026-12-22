import { dev } from '$app/env';
import type { PageLoad } from './$types';

const PREVIEWS = ['loading', 'empty', 'error'] as const;
export type Preview = (typeof PREVIEWS)[number] | null;

// ?state= previews the non-happy states while building the UI. Production ignores it.
export const load: PageLoad = ({ url }) => {
	const requested = dev ? url.searchParams.get('state') : null;
	const preview: Preview = PREVIEWS.find((p) => p === requested) ?? null;
	return { preview };
};
