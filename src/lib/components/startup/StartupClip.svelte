<script lang="ts">
	import type { Startup } from '#lib/types/index.js';
	import { amountOf, formatDate } from '#lib/format.js';
	import { headlineOf } from '#lib/today.js';
	import { tornClip } from '#lib/components/landing/torn.js';

	// The Pick startups clipping, small: the startup you are writing to stays in view.
	let { startup }: { startup: Startup } = $props();

	const head = $derived(
		headlineOf({ name: startup.name, round: startup.round, amount: amountOf(startup) })
	);
	const seed = $derived([...startup.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7));
</script>

<div class="small-paper">
	<div class="clip small-clip" style="clip-path: {tornClip(seed, 2.4)}">
		<p class="news-dateline">
			{#if startup.sourceUrl}
				<!-- eslint-disable svelte/no-navigation-without-resolve -- the funding article -->
				<a href={startup.sourceUrl} target="_blank" rel="noopener noreferrer" class="underline">
					{startup.sourceName}<span class="sr-only"> (opens in a new tab)</span>
				</a>{:else}{startup.sourceName}{/if}{#if startup.fundedAt}, <span class="whitespace-nowrap">
					{formatDate(startup.fundedAt)}
				</span>{/if}
		</p>
		<p class="news-head small-head" data-long={startup.name.length > 24 ? '' : undefined}>
			{head.lead} <mark class="small-mark">{head.marked}</mark>
		</p>
		<p class="small-body">
			<span class="italic">What they do:</span>
			{startup.description || 'only the funding article is known so far.'}
		</p>
		{#if startup.isSample}<p class="small-note">Sample, made up for practice.</p>{/if}
		<span class="mottle"></span>
	</div>
</div>

<style>
	.small-paper {
		max-width: 26rem;
		/* Clippings are paper on a desk: the one soft shadow in the system. */
		filter: drop-shadow(0 6px 8px color-mix(in srgb, var(--color-ink) 20%, transparent));
	}
	.small-clip {
		--u: 1.05px;
		--r: -1.5deg;
	}
	.small-clip .news-dateline {
		font-size: 13px;
	}
	.small-head {
		margin-top: 0.5rem;
		overflow-wrap: break-word;
		min-width: 0;
		font-size: 24px;
		line-height: 1.08;
	}
	.small-head[data-long] {
		font-size: 21px;
	}
	.small-mark {
		padding: 0 0.1em;
		border-radius: 0.25em 0.45em 0.35em 0.5em;
		background: var(--color-orange);
		color: var(--color-ink);
		box-decoration-break: clone;
		-webkit-box-decoration-break: clone;
	}
	.small-body {
		margin-top: 0.75rem;
		font-size: 16px;
		line-height: 1.4;
		overflow-wrap: break-word;
		display: -webkit-box;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.small-note {
		position: relative;
		margin-top: 0.5rem;
		font-family: var(--font-sans);
		font-size: var(--text-sm);
	}
</style>
