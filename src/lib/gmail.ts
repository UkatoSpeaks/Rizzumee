// Gmail's compose window, opened by the user. Rizzume never sends or reads mail itself.
// There is no official doc page for this URL; view=cm with to, su and body is the long-standing form.

export function gmailComposeUrl(m: { to: string; subject: string; body: string }): string {
	// encodeURIComponent, not URLSearchParams: Gmail shows a "+" for a space encoded as "+".
	const q = (k: string, v: string) => `${k}=${encodeURIComponent(v)}`;
	return `https://mail.google.com/mail/?view=cm&fs=1&${q('to', m.to)}&${q('su', m.subject)}&${q('body', m.body)}`;
}

// shortcut: Gmail documents no limit for compose links; 2000 is the long-standing safe URL length.
// Raise it only if longer links prove reliable in the user's browser.
export const GMAIL_URL_SAFE_MAX = 2000;

export const LINKEDIN_NOTE_MAX = 300;
