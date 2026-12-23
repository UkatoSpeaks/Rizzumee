// The daily limit counts emails marked sent on the current Asia/Kolkata day (AGENTS.md 8.5).

const kolkataDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });

/** Midnight in Asia/Kolkata (UTC+5:30, no daylight saving) as a UTC instant. */
export function kolkataDayStart(now: Date): Date {
	return new Date(`${kolkataDay.format(now)}T00:00:00+05:30`);
}

export function sendsLeftFrom(limit: number, usedToday: number): number {
	return Math.max(0, limit - usedToday);
}
