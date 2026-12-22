<script lang="ts">
	import { tornClip, tornTop } from './torn.js';

	// The generic email, in order. Clichés get struck out; the rest fades once the facts arrive.
	const before: { text: string; cliche: boolean }[] = [
		{ text: 'Dear Hiring Manager,', cliche: true },
		{ text: 'I hope this email finds you well.', cliche: true },
		{ text: 'I am a', cliche: false },
		{ text: 'passionate', cliche: true },
		{ text: 'developer', cliche: false },
		{ text: 'impressed by your cutting-edge company.', cliche: true }
	];
</script>

<section
	class="scene scene-email bg-paper"
	style="clip-path: {tornTop(19)}"
	aria-labelledby="email-title"
	data-scene="email"
>
	<div
		class="scene-inner relative mx-auto flex w-full max-w-app flex-col border-x px-4 pt-20 pb-20 lg:h-full lg:px-8 lg:pt-28 lg:pb-12"
	>
		<svg class="trail" data-trail="0.75,0 0.95,0.3 0.9,0.7 0.56,0.9 0.5,1" aria-hidden="true">
			<path pathLength="1" />
		</svg>

		<h2 id="email-title" class="section-head relative z-[1] max-w-[22ch]">
			Now the hard part, not sounding like everyone else
		</h2>

		<div class="email-stage relative z-[1] mt-10 grid lg:my-auto" data-email-stage>
			<p class="sr-only">
				Before: Dear Hiring Manager, I hope this email finds you well. I am a passionate developer
				impressed by your cutting-edge company. After:
			</p>
			<p class="email-huge email-before" aria-hidden="true" data-email-before>
				{#each before as w (w.text)}
					<span
						class="word"
						data-cliche={w.cliche ? '' : undefined}
						data-keep={w.cliche ? undefined : ''}
					>
						{#if w.cliche}<span class="strike" data-strike></span>{/if}{w.text}
					</span>
				{/each}
			</p>

			<p class="email-huge email-after" data-email-after>
				<span data-glue>Hi Maya, saw you</span>
				<span class="fact" data-fact>
					<span class="fact-paper" style="clip-path: {tornClip(71, 8)}">raised $3.2M</span><span
						class="fact-source"
					>
						Source: Ledger Weekly (sample)
					</span>
				</span>
				<span data-glue>and are</span>
				<span class="fact" data-fact>
					<span class="fact-paper" style="clip-path: {tornClip(83, 8)}">
						hiring two engineers
					</span><span class="fact-source">Source: Lumen Ledger careers page</span>
				</span><span data-glue>.</span>
			</p>
		</div>
	</div>
</section>

<style>
	.email-stage > p {
		grid-area: 1 / 1;
	}
	.email-huge {
		max-width: 22ch;
		font-size: clamp(2rem, 4.4vw, 4.25rem);
		font-weight: 500;
		line-height: 1.2;
		letter-spacing: -0.025em;
		overflow-wrap: break-word;
		min-width: 0;
	}
	/* Finished state first: the clean line shows; script and motion bring the generic one back. */
	.email-before {
		opacity: 0;
	}
	.email-after {
		line-height: 1.75;
	}
	.word {
		position: relative;
		display: inline-block;
		margin-right: 0.26em;
	}
	.strike {
		position: absolute;
		left: -2%;
		right: -2%;
		top: 52%;
		height: 0.14em;
		border-radius: 0.1em;
		background: var(--color-orange);
		transform: scaleX(0);
		transform-origin: left center;
	}
	.fact {
		position: relative;
		display: inline-block;
		line-height: 1.1;
	}
	.fact-paper {
		display: inline-block;
		padding: 0.06em 0.28em 0.1em;
		background: var(--color-newsprint);
		font-family: var(--font-news);
		font-weight: 600;
		letter-spacing: -0.01em;
		rotate: -1.5deg;
		filter: drop-shadow(0 3px 4px color-mix(in srgb, var(--color-ink) 22%, transparent));
	}
	.fact:nth-of-type(2) .fact-paper {
		rotate: 1.2deg;
	}
	.fact-source {
		position: absolute;
		left: 0.3em;
		top: calc(100% + 0.25rem);
		font-size: var(--text-sm);
		font-weight: 400;
		letter-spacing: 0;
		line-height: 1.2;
		white-space: nowrap;
		color: var(--color-muted);
	}
</style>
