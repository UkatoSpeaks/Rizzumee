<script lang="ts">
	import { tornClip, tornTop } from './torn.js';

	// Answers come only from AGENTS.md.
	const faqs = [
		{
			q: 'Does it ever send email on its own?',
			a: 'No. Every email waits for you to approve that exact text, and there is no approve all button. Dry run is on by default, so approved emails are logged, not sent, until you switch it off.'
		},
		{
			q: 'How does it find the founder’s email?',
			a: 'It looks for a publicly listed work email first, then asks finders like Hunter and GetProspect within their free credits. It never guesses an address and calls it verified. You can always paste one yourself.'
		},
		{
			q: 'Where do the startups come from?',
			a: 'Funding news feeds, or a startup you paste in. Each one is scored on AI or SaaS fit, a seed or Series A round, a small team, funding in the last 60 days, and hiring or remote.'
		},
		{
			q: 'Will the email sound like AI wrote it?',
			a: 'AI writes only a two or three sentence opening, built from facts with source links. Your template is used exactly as you saved it. Phrases like “I hope this email finds you well” are banned.'
		},
		{
			q: 'How many emails can I send?',
			a: 'Ten a day by default, enforced on the server. At most one follow-up, four or five days later, and it also needs your approval. Follow-ups stop after any reply or bounce.'
		}
	];
	const columns = [faqs.slice(0, 3), faqs.slice(3)];

	const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const shown = 'inset(0 0 0 0)';
	const hidden = 'inset(0 0 100% 0)';

	// Opens and closes with a clip and fade; the native toggle still works without script.
	function toggle(e: MouseEvent) {
		const details = (e.currentTarget as HTMLElement).parentElement as HTMLDetailsElement;
		const answer = details.querySelector<HTMLElement>('.qa-answer');
		if (!answer || reduced()) return;
		e.preventDefault();
		const opening = !details.open;
		if (opening) details.open = true;
		const anim = answer.animate(
			[
				{ opacity: 0, transform: 'translateY(-6px)', clipPath: hidden },
				{ opacity: 1, transform: 'translateY(0)', clipPath: shown }
			],
			{
				duration: 260,
				easing: 'cubic-bezier(0.2, 0, 0, 1)',
				direction: opening ? 'normal' : 'reverse'
			}
		);
		if (!opening) anim.onfinish = () => (details.open = false);
	}
</script>

<section
	id="faq"
	class="scene scene-faq bg-paper"
	style="clip-path: {tornTop(37)}"
	aria-labelledby="faq-title"
	data-scene="faq"
>
	<div
		class="scene-inner relative mx-auto w-full max-w-app border-x px-4 pt-20 pb-24 lg:px-8 lg:pt-28 lg:pb-32"
	>
		<svg class="trail" data-trail="0.5,0 0.975,0.14 0.975,0.9 0.5,1" aria-hidden="true">
			<path pathLength="1" />
		</svg>

		<h2 id="faq-title" class="section-head relative z-[1]">Questions people ask</h2>

		<div class="qa-sheet clip relative z-[1] mt-10 lg:mt-14" style="clip-path: {tornClip(53, 1.2)}">
			<p class="qa-masthead">The Q&amp;A column</p>
			<div class="qa-cols">
				{#each columns as col, c (c)}
					<div class="qa-col">
						{#each col as faq (faq.q)}
							<details class="qa-item">
								<summary class="qa-q" onclick={toggle}>
									<span class="min-w-0"><span class="qa-mark">Q.</span> {faq.q}</span>
									<span class="qa-toggle" aria-hidden="true"></span>
								</summary>
								<p class="qa-answer"><span class="qa-mark">A.</span> {faq.a}</p>
							</details>
						{/each}
					</div>
				{/each}
			</div>
			<span class="mottle"></span>
		</div>
	</div>
</section>

<style>
	.qa-sheet {
		padding: 2rem 1.25rem 2.5rem;
		filter: none;
	}
	.qa-masthead {
		padding-bottom: 0.75rem;
		border-bottom: 3px double var(--color-ink);
		font-size: 1.75rem;
		font-weight: 600;
		line-height: 1;
	}
	.qa-cols {
		display: grid;
		gap: 0 2.5rem;
	}
	.qa-item {
		border-bottom: 1px solid color-mix(in srgb, var(--color-ink) 25%, transparent);
	}
	.qa-q {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		padding: 1.1rem 0;
		cursor: pointer;
		list-style: none;
		font-size: 1.25rem;
		font-weight: 600;
		line-height: 1.25;
	}
	.qa-q::-webkit-details-marker {
		display: none;
	}
	.qa-q:hover {
		text-decoration: underline;
		text-underline-offset: 0.18em;
	}
	.qa-q:focus-visible {
		outline: 2px solid var(--color-ink);
		outline-offset: 2px;
	}
	.qa-mark {
		font-style: italic;
	}
	/* A plus that turns into a minus: one bar rotates away. */
	.qa-toggle {
		position: relative;
		flex: none;
		width: 0.9rem;
		height: 0.9rem;
	}
	.qa-toggle::before,
	.qa-toggle::after {
		content: '';
		position: absolute;
		left: 0;
		top: 50%;
		width: 100%;
		height: 2px;
		background: var(--color-ink);
		transition: transform 200ms var(--ease-quick);
	}
	.qa-toggle::after {
		transform: rotate(90deg);
	}
	.qa-item[open] .qa-toggle::after {
		transform: rotate(0deg);
	}
	.qa-answer {
		padding: 0 0 1.25rem;
		max-width: 52ch;
		font-size: 1.0625rem;
		line-height: 1.5;
	}
	@media (prefers-reduced-motion: reduce) {
		.qa-toggle::before,
		.qa-toggle::after {
			transition: none;
		}
	}
	@media (min-width: 64rem) {
		.qa-sheet {
			padding: 2.5rem 2.5rem 3rem;
		}
		.qa-masthead {
			font-size: 2.25rem;
		}
		.qa-cols {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
		.qa-col + .qa-col {
			padding-left: 2.5rem;
			border-left: 1px solid color-mix(in srgb, var(--color-ink) 25%, transparent);
		}
	}
</style>
