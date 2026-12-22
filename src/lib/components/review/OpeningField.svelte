<script lang="ts">
	import type { Fact } from '#lib/types/index.js';
	import { highlightSegments } from '#lib/review.js';

	let {
		value = $bindable(),
		facts,
		activeFact,
		id,
		describedby,
		readonly = false,
		ref = $bindable(null)
	}: {
		value: string;
		facts: Fact[];
		/** The fact being focused or hovered in the side panel; its words light up fully. */
		activeFact: number | null;
		id: string;
		describedby?: string;
		readonly?: boolean;
		ref?: HTMLTextAreaElement | null;
	} = $props();

	const segments = $derived(highlightSegments(value, facts));
</script>

<!-- A textarea can't hold marks, so a mirror with the same text paints the highlighter behind it. -->
<div class="opening">
	<!-- prettier-ignore -->
	<div class="mirror" aria-hidden="true">{#each segments as seg, i (i)}{#if seg.fact === null}{seg.text}{:else}<mark class={['hl', { on: activeFact === seg.fact, dim: activeFact !== null && activeFact !== seg.fact }]}>{seg.text}</mark>{/if}{/each}</div>
	<textarea
		bind:this={ref}
		bind:value
		{id}
		{readonly}
		aria-describedby={describedby}
		rows="3"
		spellcheck="true"></textarea>
</div>

<style>
	.opening {
		display: grid;
	}
	.mirror,
	textarea {
		grid-area: 1 / 1;
		margin: 0;
		padding: 0;
		border: 0;
		font: inherit;
		font-size: var(--text-md);
		line-height: 1.6;
		letter-spacing: normal;
		white-space: pre-wrap;
		overflow-wrap: break-word;
	}
	.mirror {
		color: transparent;
	}
	/* Keeps a trailing newline as tall as the textarea's own empty last line. */
	.mirror::after {
		content: ' ';
	}
	textarea {
		position: relative;
		resize: none;
		overflow: hidden;
		background: transparent;
		color: var(--color-ink);
	}
	textarea:focus-visible {
		outline: 2px solid var(--color-ink);
		outline-offset: 6px;
		border-radius: 2px;
	}
	.hl {
		border-radius: 3px;
		background: color-mix(in srgb, var(--color-orange) 45%, var(--color-paper));
		color: transparent;
		box-decoration-break: clone;
		transition: background-color 150ms var(--ease-quick);
	}
	.hl.on {
		background: var(--color-orange);
	}
	.hl.dim {
		background: color-mix(in srgb, var(--color-orange) 18%, var(--color-paper));
	}
	@media (prefers-reduced-motion: reduce) {
		.hl {
			transition: none;
		}
	}
</style>
