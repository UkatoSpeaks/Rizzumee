// The email body as Gmail receives it. In the template, **words** mark bold. Pasted as HTML,
// links become clickable and bold shows; anywhere only plain text works, the marks are dropped.

const BOLD = /\*\*(.+?)\*\*/g;
// Stops before trailing punctuation, so "see https://x.dev." links only https://x.dev.
const URL = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'"]/g;

/** The text without bold marks: for the Gmail link, LinkedIn and the saved copy. */
export const plainText = (body: string) => body.replace(BOLD, '$1');

const escape = (s: string) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The same email as HTML for the clipboard: bold, clickable links, line breaks kept. */
export function richHtml(body: string): string {
	return escape(body)
		.replace(URL, (u) => `<a href="${u}">${u}</a>`)
		.replace(BOLD, '<b>$1</b>')
		.replace(/\r?\n/g, '<br>');
}
