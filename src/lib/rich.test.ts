import { describe, expect, it } from 'vitest';
import { plainText, richHtml } from './rich';

describe('email formatting', () => {
	it('drops bold marks in plain text', () => {
		expect(plainText('I built **Kavach** and **ApplyAI**.')).toBe('I built Kavach and ApplyAI.');
	});

	it('turns links into clickable ones, without trailing punctuation', () => {
		expect(richHtml('Portfolio: https://ukato.vercel.app.')).toBe(
			'Portfolio: <a href="https://ukato.vercel.app">https://ukato.vercel.app</a>.'
		);
		expect(richHtml('(https://github.com/UkatoSpeaks)')).toBe(
			'(<a href="https://github.com/UkatoSpeaks">https://github.com/UkatoSpeaks</a>)'
		);
	});

	it('bolds, keeps line breaks, and escapes HTML so the text cannot inject markup', () => {
		expect(richHtml('**Kavach** – https://kavach-scan.vercel.app\n- <b>x</b> & y')).toBe(
			'<b>Kavach</b> – <a href="https://kavach-scan.vercel.app">https://kavach-scan.vercel.app</a><br>- &lt;b&gt;x&lt;/b&gt; &amp; y'
		);
	});

	it('keeps a link with a query string whole', () => {
		expect(richHtml('https://a.dev/x?y=1&z=2')).toBe(
			'<a href="https://a.dev/x?y=1&amp;z=2">https://a.dev/x?y=1&amp;z=2</a>'
		);
	});
});
