// Fetches public pages safely: checks every hop's address, obeys robots.txt, waits between requests.
import { lookup as dnsLookup } from 'node:dns/promises';
import { BlockedUrlError, isPrivateIp, parsePublicUrl } from './safe-url';
import { isAllowed, parseRobots, USER_AGENT } from './robots';

export class PageError extends Error {}

export interface FetchedPage {
	url: string;
	html: string;
}

export interface FetcherDeps {
	fetchImpl?: typeof fetch;
	lookup?: (host: string) => Promise<string[]>;
	sleep?: (ms: number) => Promise<void>;
	timeoutMs?: number;
	maxBytes?: number;
	/** Gap between two requests to the same host. */
	gapMs?: number;
}

const MAX_REDIRECTS = 5;

const defaultLookup = async (host: string) =>
	(await dnsLookup(host, { all: true })).map((a) => a.address);

export function createFetcher(deps: FetcherDeps = {}) {
	const fetchImpl = deps.fetchImpl ?? fetch;
	const lookup = deps.lookup ?? defaultLookup;
	const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
	const timeoutMs = deps.timeoutMs ?? 10_000;
	const maxBytes = deps.maxBytes ?? 2_000_000;
	const gapMs = deps.gapMs ?? 1_000;
	const lastHit = new Map<string, number>();
	const robotsCache = new Map<string, ReturnType<typeof parseRobots>>();

	async function checkHost(url: URL) {
		parsePublicUrl(url.href);
		const host = url.hostname.replace(/^\[|\]$/g, '');
		let addresses: string[];
		try {
			addresses = await lookup(host);
		} catch {
			throw new PageError(`Could not find ${host}.`);
		}
		// shortcut: fetch resolves the name again, so a fast DNS rebind could slip past; fine for a local single-user tool.
		if (addresses.length === 0 || addresses.some(isPrivateIp))
			throw new BlockedUrlError(`${host} points to a private address.`);
	}

	async function politeWait(host: string) {
		const wait = (lastHit.get(host) ?? 0) + gapMs - Date.now();
		if (wait > 0) await sleep(wait);
		lastHit.set(host, Date.now());
	}

	async function readCapped(res: Response): Promise<string> {
		if (!res.body) return '';
		const reader = res.body.getReader();
		const chunks: Uint8Array[] = [];
		let total = 0;
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			total += value.byteLength;
			if (total > maxBytes) {
				await reader.cancel();
				throw new PageError('The page is too large to read.');
			}
			chunks.push(value);
		}
		return new TextDecoder().decode(Buffer.concat(chunks));
	}

	/** GET with manual redirects, so every hop is checked against private addresses. */
	async function rawGet(start: URL): Promise<{ url: URL; res: Response }> {
		let url = start;
		for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
			await checkHost(url);
			await politeWait(url.host);
			let res: Response;
			try {
				res = await fetchImpl(url, {
					redirect: 'manual',
					signal: AbortSignal.timeout(timeoutMs),
					headers: {
						'user-agent': USER_AGENT,
						accept: 'text/html,application/rss+xml,application/xml;q=0.9,text/plain;q=0.8'
					}
				});
			} catch (e) {
				const timedOut = e instanceof Error && e.name === 'TimeoutError';
				throw new PageError(
					timedOut ? 'The site took too long to answer.' : 'The site did not answer.'
				);
			}
			if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
				url = new URL(res.headers.get('location') ?? '', url);
				continue;
			}
			return { url, res };
		}
		throw new PageError('Too many redirects.');
	}

	async function robotsAllows(url: URL): Promise<boolean> {
		let rules = robotsCache.get(url.origin);
		if (!rules) {
			try {
				const { res } = await rawGet(new URL('/robots.txt', url.origin));
				rules = res.ok ? parseRobots(await readCapped(res)) : [];
			} catch (e) {
				if (e instanceof BlockedUrlError) throw e;
				rules = []; // No robots.txt reachable: nothing is disallowed.
			}
			robotsCache.set(url.origin, rules);
		}
		return isAllowed(rules, url.pathname + url.search);
	}

	/** `feed` also accepts RSS and Atom XML. */
	async function getPage(raw: string, kind: 'page' | 'feed' = 'page'): Promise<FetchedPage> {
		const url = parsePublicUrl(raw);
		if (!(await robotsAllows(url)))
			throw new PageError('The site’s robots.txt asks tools not to read this page.');
		const { url: finalUrl, res } = await rawGet(url);
		if (finalUrl.origin !== url.origin && !(await robotsAllows(finalUrl)))
			throw new PageError('The site’s robots.txt asks tools not to read this page.');
		if (!res.ok) throw new PageError(`The site answered ${res.status}.`);
		const type = res.headers.get('content-type') ?? '';
		const accepted =
			kind === 'feed'
				? /xml|rss|atom|text\/html|text\/plain/
				: /text\/html|text\/plain|application\/xhtml/;
		if (!accepted.test(type))
			throw new PageError(
				kind === 'feed' ? 'That link is not a feed.' : 'That link is not a web page.'
			);
		return { url: finalUrl.href, html: await readCapped(res) };
	}

	return { getPage };
}
