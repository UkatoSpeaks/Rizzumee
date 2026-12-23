<script lang="ts">
	import type { Startup } from '#lib/types/index.js';
	import { resolve } from '$app/paths';
	import { amountOf, formatDate } from '#lib/format.js';
	import { headlineOf, MATCH_LABEL, matchOf, reasonsOf } from '#lib/today.js';
	import { tornClip } from '#lib/components/landing/torn.js';

	// kept: the KEPT stamp has landed and the startup page is about to open.
	let { startup, kept = false }: { startup: Startup; kept?: boolean } = $props();

	const head = $derived(
		headlineOf({ name: startup.name, round: startup.round, amount: amountOf(startup) })
	);
	const match = $derived(matchOf(startup.reasons));
	const why = $derived(reasonsOf(startup.reasons));
	// A stable tear per startup, so server and browser draw the same edge.
	const seed = $derived([...startup.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7));
</script>

<article aria-labelledby="focus-name" class="desk">
	<div class="desk-paper">
		<div class="clip desk-clip" style="clip-path: {tornClip(seed, 1.6)}">
			<p class="news-dateline">
				{#if startup.sourceUrl}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- the funding article -->
					<a href={startup.sourceUrl} target="_blank" rel="noopener noreferrer" class="underline">
						{startup.sourceName}<span class="sr-only"> (opens in a new tab)</span>
					</a>{:else}{startup.sourceName}{/if}{#if startup.fundedAt}, <span
						class="whitespace-nowrap"
					>
						{formatDate(startup.fundedAt)}
					</span>{/if}
			</p>
			<h2
				id="focus-name"
				tabindex="-1"
				data-long={startup.name.length > 30 ? '' : undefined}
				class="news-head desk-head outline-offset-4"
			>
				{head.lead} <mark class="desk-mark">{head.marked}</mark>
			</h2>
			<div class="desk-cols">
				<p class="desk-body">
					<span class="italic">What they do:</span>
					{startup.description ||
						(startup.researchedAt
							? 'their website could not be read.'
							: 'only the funding article is known so far.')}
					{#if startup.location}Based in {startup.location}.{/if}
				</p>
				<div class="halftone ht-bars" aria-hidden="true"></div>
			</div>
			{#if !startup.domain}
				<p class="desk-note">
					{#if startup.websiteGuess}
						Might be {startup.websiteGuess.domain}. You confirm it after Keep.
					{:else}
						No website yet. You add it after Keep.
					{/if}
				</p>
			{/if}
			{#if startup.isSample}<p class="desk-note">Sample, made up for practice.</p>{/if}
			<span class="mottle"></span>
			<svg class="desk-pencil" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
				<path d="M4 8 L96 32" pathLength="1" />
			</svg>
		</div>
		<p class="stamp-mark match-stamp" data-match={match}>
			<span class="sr-only">Match: </span>{MATCH_LABEL[match]}
		</p>
		{#if kept}<p class="stamp-mark kept-stamp" aria-hidden="true">Kept</p>{/if}
	</div>

	<dl class="why">
		{#if why.fits.length > 0}
			<dt>Why it could suit you</dt>
			<dd>{why.fits.slice(0, 3).join('. ')}.</dd>
		{/if}
		{#if why.misses.length > 0}
			<dt>Might not suit you</dt>
			<dd>{why.misses.join('. ')}.</dd>
		{/if}
		{#if why.unknown.length > 0}
			<dt>We don’t know yet</dt>
			<dd class="text-muted">{why.unknown.join(', ')}</dd>
		{/if}
	</dl>
	<p class="mt-3 text-sm">
		<a class="underline" href={resolve('/startups/[id]', { id: startup.id })}>
			More about {startup.name}
		</a>
	</p>
</article>

<style>
	.desk-paper {
		position: relative;
		max-width: 45rem;
		padding-top: 0.75rem;
		/* Clippings are paper on a desk: the one soft shadow in the system. */
		filter: drop-shadow(0 8px 10px color-mix(in srgb, var(--color-ink) 22%, transparent));
	}
	.desk-clip {
		--u: 1.2px;
		--r: -1.2deg;
	}
	.desk-clip .news-dateline {
		font-size: 14px;
	}
	.desk-head {
		margin-top: 0.5rem;
		max-width: 22ch;
		font-size: 31px;
		line-height: 1.06;
	}
	.desk-head[data-long] {
		font-size: 26px;
	}
	/* The landing highlighter, but able to wrap: long amounts ("Rs 75 Cr pre-seed round") must not overflow at 375px. */
	.desk-mark {
		padding: 0 0.1em;
		border-radius: 0.25em 0.45em 0.35em 0.5em;
		background: var(--color-orange);
		color: var(--color-ink);
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
	}
	.desk-cols {
		display: grid;
		gap: 1rem;
		margin-top: 1rem;
	}
	.desk-body {
		max-width: 46ch;
		font-size: 17px;
		line-height: 1.4;
	}
	.desk-cols .halftone {
		display: none;
	}
	.desk-note {
		position: relative;
		margin-top: 0.75rem;
		font-family: var(--font-sans);
		font-size: var(--text-sm);
	}
	.match-stamp {
		position: absolute;
		top: 0;
		right: 0.75rem;
		rotate: 7deg;
		font-size: var(--text-sm);
	}
	.match-stamp[data-match='maybe'] {
		border-color: var(--color-ink);
		color: var(--color-ink);
	}
	.match-stamp[data-match='not'] {
		border-color: var(--color-muted);
		color: var(--color-muted);
	}
	.kept-stamp {
		position: absolute;
		left: 50%;
		top: 45%;
		font-size: var(--text-xl);
		translate: -50% -50%;
		rotate: -8deg;
		animation: stamp-in 250ms var(--ease-quick) both;
	}
	@keyframes stamp-in {
		from {
			opacity: 0;
			scale: 1.4;
		}
	}
	/* The pencil line only shows while a skipped clipping leaves (the page adds .skipping). */
	.desk-pencil {
		position: absolute;
		inset: 20% 3%;
		width: 94%;
		height: 60%;
		overflow: visible;
		pointer-events: none;
	}
	.desk-pencil path {
		fill: none;
		stroke: color-mix(in srgb, var(--color-ink) 80%, transparent);
		stroke-width: 3;
		stroke-linecap: round;
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
	}
	:global(.skipping) .desk-pencil path {
		animation: pencil 120ms linear forwards;
	}
	@keyframes pencil {
		to {
			stroke-dashoffset: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.kept-stamp,
		:global(.skipping) .desk-pencil path {
			animation: none;
		}
	}
	.why {
		display: grid;
		gap: 0.25rem 1.5rem;
		max-width: 45rem;
		margin-top: 1.75rem;
	}
	.why dt {
		font-weight: 500;
	}
	.why dd + dt {
		margin-top: 0.5rem;
	}
	@media (min-width: 40rem) {
		.desk-cols {
			grid-template-columns: minmax(0, 1fr) 9rem;
			align-items: end;
		}
		.desk-cols .halftone {
			display: block;
		}
		.why {
			grid-template-columns: 13rem minmax(0, 1fr);
		}
		.why dd + dt {
			margin-top: 0;
		}
	}
	@media (min-width: 64rem) {
		.desk-clip {
			--u: 1.6px;
		}
		.desk-clip .news-dateline {
			font-size: 15px;
		}
		.desk-head {
			font-size: 40px;
		}
		.desk-head[data-long] {
			font-size: 32px;
		}
	}
</style>
