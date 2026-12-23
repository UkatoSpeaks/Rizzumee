// Matching names to links in code. A website or LinkedIn link is only used when it clearly matches.

const SUFFIXES =
	/\b(technologies|technology|tech|labs?|ai|inc|ltd|limited|pvt|private|llp|llc|corp|corporation|co|hq|app|io|india|global|solutions|ventures)\b/g;

const letters = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** "Acme Labs Pvt Ltd" and "acme" share the key "acme", so two feeds' reports merge. */
export function nameKey(name: string): string {
	const base = letters(name).replace(/[^a-z0-9 ]/g, ' ');
	const key = base.replace(SUFFIXES, ' ').replace(/\s+/g, '');
	return key || base.replace(/\s+/g, '');
}

// Links in articles that are never a startup's own site.
const NOT_A_COMPANY =
	/(^|\.)(linkedin|twitter|x|facebook|instagram|youtube|youtu|t|bit|crunchbase|tracxn|wikipedia|google|apple|medium|substack|github|wellfound|angel|play\.google|apps\.apple|whatsapp|telegram|threads|reddit|inc42|yourstory|entrackr|techcrunch|economictimes|livemint|moneycontrol|vccircle|businessstandard|thehindu|ndtv|reuters|bloomberg|forbes|news\.ycombinator|ycombinator|producthunt|sequoiacap|accel|lightspeed|a16z)\.[a-z.]+$/;

const hostOf = (url: string) => {
	try {
		const u = new URL(url);
		return u.protocol === 'http:' || u.protocol === 'https:'
			? u.hostname.toLowerCase().replace(/^www\./, '')
			: null;
	} catch {
		return null;
	}
};

/** The first label of a host: "getacme" for getacme.com, "acme" for app.acme.ai is "app"... so skip common prefixes. */
function siteLabel(host: string): string {
	const parts = host.split('.');
	const first = ['app', 'web', 'www', 'home', 'go', 'try'].includes(parts[0]) ? parts[1] : parts[0];
	return first ?? '';
}

function matches(label: string, key: string): boolean {
	if (!label || !key) return false;
	const l = label.replace(/[^a-z0-9]/g, '');
	if (l === key) return true;
	// getacme.com, acmehq.com, tryacme.ai
	if (key.length >= 4 && l.includes(key) && l.length - key.length <= 4) return true;
	// "Acme Health" on acme.health or acmehealth.com is caught above; "Acmeco" on acme.co here
	return l.length >= 5 && key.startsWith(l);
}

/**
 * The startup's website from the article's own links: exactly one domain must match the company
 * name. None or several means unsure, and the user adds it. Never a guess.
 */
export function pickWebsite(
	company: string,
	links: readonly string[],
	newsHost: string
): string | null {
	const key = nameKey(company);
	const found = new Set<string>();
	for (const link of links) {
		const host = hostOf(link);
		if (!host || host === newsHost || host.endsWith(`.${newsHost}`) || NOT_A_COMPANY.test(host))
			continue;
		if (matches(siteLabel(host), key)) found.add(host.split('.').slice(-3).join('.'));
	}
	return found.size === 1 ? [...found][0] : null;
}

/** linkedin.com/company/<slug> from the links when the slug matches the company. */
export function companyLinkedin(company: string, links: readonly string[]): string | null {
	const key = nameKey(company);
	for (const link of links) {
		const m = link.match(/^https?:\/\/([a-z]{2,3}\.)?linkedin\.com\/company\/([^/?#]+)/i);
		if (!m) continue;
		const slug = decodeURIComponent(m[2])
			.toLowerCase()
			.replace(/[^a-z0-9]/g, '');
		if (slug === key || (key.length >= 4 && slug.startsWith(key)))
			return `https://www.linkedin.com/company/${m[2]}`;
	}
	return null;
}

/** linkedin.com/in/<slug> from the links when the slug holds the person's first and last name. */
export function personLinkedin(fullName: string, links: readonly string[]): string | null {
	const tokens = letters(fullName)
		.split(/\s+/)
		.map((t) => t.replace(/[^a-z]/g, ''))
		.filter((t) => t.length >= 2);
	if (tokens.length < 2) return null;
	const [first, last] = [tokens[0], tokens[tokens.length - 1]];
	for (const link of links) {
		const m = link.match(/^https?:\/\/([a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#]+)/i);
		if (!m) continue;
		const slug = decodeURIComponent(m[2]).toLowerCase();
		if (slug.includes(first) && slug.includes(last)) return `https://www.linkedin.com/in/${m[2]}`;
	}
	return null;
}

/** LinkedIn's own people search, opened by the user. Rizzume never reads LinkedIn. */
export function linkedinSearch(fullName: string, company: string): string {
	return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(`${fullName} ${company}`.trim())}`;
}
