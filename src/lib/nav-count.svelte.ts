// A page publishes its own count to the nav, so the nav pill and the page change on the same frame
// instead of the nav waiting for the server to reload.
import { getContext, setContext } from 'svelte';

const KEY = Symbol('nav-count');

export interface NavCount {
	/** Startups left to check, while Pick startups is open; null elsewhere. */
	toCheck: number | null;
}

export function provideNavCount() {
	const count = $state<NavCount>({ toCheck: null });
	return setContext(KEY, count);
}
export const useNavCount = () => getContext<NavCount | undefined>(KEY);
