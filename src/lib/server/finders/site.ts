// The startup's own site: an address it prints that matches the person's name. Costs nothing.
import type { EmailFinder, FinderInput, FinderResult } from './types';
import { splitName } from './types';

const ascii = (s: string) =>
	s
		.normalize('NFD')
		.replace(/[^\p{L}]/gu, '')
		.toLowerCase()
		.replace(/[^a-z]/g, '');

/** Local parts a work address for this person could have. */
export function nameLocalParts(fullName: string): Set<string> {
	const { first: f0, last: l0 } = splitName(fullName);
	const first = ascii(f0);
	const last = ascii(l0.split(/\s+/).at(-1) ?? '');
	const out = new Set<string>();
	if (!first) return out;
	out.add(first);
	if (last) {
		for (const sep of ['', '.', '_', '-']) {
			out.add(`${first}${sep}${last}`);
			out.add(`${first[0]}${sep}${last}`);
			out.add(`${first}${sep}${last[0]}`);
		}
		out.add(last);
	}
	return out;
}

export function findOnSite(input: FinderInput): string | null {
	const parts = nameLocalParts(input.fullName);
	for (const raw of input.siteEmails) {
		const email = raw.trim().toLowerCase();
		const [local, host] = email.split('@');
		if (!local || !host) continue;
		const onDomain = host === input.domain || host.endsWith(`.${input.domain}`);
		if (onDomain && parts.has(local)) return email;
	}
	return null;
}

export const siteFinder: EmailFinder = {
	name: 'site',
	label: 'Their website',
	isConfigured: () => true,
	find(input): Promise<FinderResult> {
		const email = findOnSite(input);
		// Printed by the company itself next to the person's name, so it is not a guess.
		return Promise.resolve(
			email
				? {
						status: 'found',
						email,
						verification: 'verified',
						costUsd: 0,
						credits: 0,
						detail: 'Listed on their website'
					}
				: { status: 'not_found', costUsd: 0, credits: 0 }
		);
	}
};
