// Display helpers. Timestamps are stored in UTC and shown in Asia/Kolkata (AGENTS.md section 5).
const DAY = 24 * 60 * 60 * 1000;

const dateFormat = new Intl.DateTimeFormat('en-IN', {
	timeZone: 'Asia/Kolkata',
	day: 'numeric',
	month: 'short',
	year: 'numeric'
});

export function formatDate(iso: string): string {
	return dateFormat.format(new Date(iso));
}

export function daysAgo(iso: string, now: Date): string {
	const days = Math.floor((now.getTime() - new Date(iso).getTime()) / DAY);
	if (days <= 0) return 'today';
	return days === 1 ? '1 day ago' : `${days} days ago`;
}

export function formatAmount(usd: number | null): string {
	if (usd === null) return 'Not disclosed';
	if (usd >= 1_000_000) return `$${Number((usd / 1_000_000).toFixed(1))}M`;
	return `$${Math.round(usd / 1000)}K`;
}

export function plural(n: number, one: string, many: string): string {
	return `${n} ${n === 1 ? one : many}`;
}

const dateTimeFormat = new Intl.DateTimeFormat('en-IN', {
	timeZone: 'Asia/Kolkata',
	day: 'numeric',
	month: 'short',
	hour: 'numeric',
	minute: '2-digit'
});

/** "23 Dec, 4:05 pm" in Asia/Kolkata. */
export function formatDateTime(iso: string): string {
	return dateTimeFormat.format(new Date(iso));
}

/** The amount in dollars, or as the article wrote it ("Rs 75 Cr"), or null when not disclosed. */
export function amountOf(s: {
	amountUsd: number | null;
	amountText?: string | null;
}): string | null {
	if (s.amountUsd !== null) return formatAmount(s.amountUsd);
	return s.amountText ?? null;
}
