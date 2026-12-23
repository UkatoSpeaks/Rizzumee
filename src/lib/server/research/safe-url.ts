// Blocks URLs that could reach this laptop or its network (AGENTS.md 8.11).
import { isIP } from 'node:net';

export class BlockedUrlError extends Error {}

/** Parses a user-typed site ("acme.ai", "https://acme.ai/x") into an http(s) URL, or throws. */
export function parsePublicUrl(raw: string): URL {
	const trimmed = raw.trim();
	const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
	let url: URL;
	try {
		url = new URL(withScheme);
	} catch {
		throw new BlockedUrlError(`"${raw}" is not a web address.`);
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:')
		throw new BlockedUrlError('Only http and https links can be read.');
	if (url.username || url.password) throw new BlockedUrlError('Links with a login are not read.');
	const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
	if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local'))
		throw new BlockedUrlError('Local addresses are blocked.');
	if (isIP(host) && isPrivateIp(host)) throw new BlockedUrlError('Private addresses are blocked.');
	if (!isIP(host) && !host.includes('.')) throw new BlockedUrlError('That is not a public site.');
	return url;
}

/** The site's domain without www, used to spot duplicates. */
export function normalizeDomain(raw: string): string {
	return parsePublicUrl(raw)
		.hostname.toLowerCase()
		.replace(/^www\./, '');
}

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
export function isPrivateIp(ip: string): boolean {
	const v = isIP(ip);
	if (v === 4) {
		const [a, b] = ip.split('.').map(Number);
		return (
			a === 0 ||
			a === 10 ||
			a === 127 ||
			(a === 100 && b >= 64 && b <= 127) ||
			(a === 169 && b === 254) ||
			(a === 172 && b >= 16 && b <= 31) ||
			(a === 192 && b === 168) ||
			(a === 198 && (b === 18 || b === 19)) ||
			a >= 224
		);
	}
	if (v === 6) {
		const x = ip.toLowerCase();
		const mapped = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
		if (mapped) return isPrivateIp(mapped[1]);
		return (
			x === '::' ||
			x === '::1' ||
			x.startsWith('fc') ||
			x.startsWith('fd') ||
			/^fe[89ab]/.test(x) ||
			x.startsWith('ff') ||
			x.startsWith('::ffff:')
		);
	}
	return true;
}
