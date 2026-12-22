<script lang="ts">
	import type { Draft, Startup } from '#lib/types/index.js';
	import { tornClip } from '#lib/components/landing/torn.js';

	let {
		draft,
		startup,
		opening,
		activeFact = $bindable(),
		onfind
	}: {
		draft: Draft;
		startup: Startup | undefined;
		/** The opening as edited now, to say which facts it still uses. */
		opening: string;
		activeFact: number | null;
		/** Selects the fact's words in the opening. */
		onfind: (index: number) => void;
	} = $props();

	const used = (quote: string | null) =>
		quote !== null && opening.toLowerCase().includes(quote.toLowerCase());
</script>

<div class="px-4 py-6 lg:px-6">
	<h2 class="label">Person</h2>
	<p class="mt-3 text-lg font-medium break-words">{draft.contact.name}</p>
	<p class="text-muted">{draft.contact.role}{startup ? `, ${startup.name}` : ''}</p>
	<p class="mt-3 text-sm break-all">{draft.contact.email}</p>
	<div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
		{#if draft.contact.verified}
			<span class="tag bg-green text-paper">Verified</span>
		{:else}
			<span class="tag border border-gold bg-paper text-ink">Not verified</span>
		{/if}
		<span class="text-sm text-muted">{draft.contact.emailSource}</span>
	</div>
</div>

<div class="border-t px-4 py-6 lg:px-6">
	<h2 class="label">Facts</h2>
	<p class="mt-2 text-sm text-muted">Every line about them comes from one of these.</p>
	<ul class="facts mt-4">
		{#each draft.facts as fact, i (fact.text)}
			{const inOpening = $derived(used(fact.quote))}
			<li>
				<button
					type="button"
					class={['fact', { on: activeFact === i }]}
					style="clip-path: {tornClip(11 + i * 7, 4)}; rotate: {i % 2 ? 0.6 : -0.6}deg"
					aria-describedby="fact-use-{i}"
					onfocus={() => (activeFact = i)}
					onblur={() => (activeFact = null)}
					onmouseenter={() => (activeFact = i)}
					onmouseleave={() => (activeFact = null)}
					onclick={() => inOpening && onfind(i)}
				>
					<span class="fact-text">{fact.text}</span>
				</button>
				<p class="mt-2 text-sm">
					<!-- eslint-disable svelte/no-navigation-without-resolve -- external source link -->
					<a
						class="text-navy underline underline-offset-4"
						href={fact.sourceUrl}
						target="_blank"
						rel="noopener noreferrer"
					>
						{fact.sourceName}
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
				</p>
				<p id="fact-use-{i}" class="text-sm text-muted">
					{inOpening ? 'Highlighted in the opening' : 'Not used in the opening'}
				</p>
			</li>
		{/each}
	</ul>
</div>

<style>
	.tag {
		display: inline-flex;
		align-items: center;
		height: 24px;
		padding-inline: 12px;
		border-radius: 999px;
		font-size: var(--text-label);
		font-weight: 500;
	}
	.facts {
		display: grid;
		gap: 1.25rem;
	}
	/* A small newspaper clipping: the one material shared with the landing page. */
	.fact {
		display: block;
		width: 100%;
		padding: 12px 16px 16px;
		background: var(--color-newsprint);
		color: var(--color-ink);
		font-family: var(--font-news);
		font-size: var(--text-md);
		line-height: 1.35;
		text-align: left;
		transition: background-color 150ms var(--ease-quick);
	}
	.fact:focus-visible {
		outline: 2px solid var(--color-ink);
		outline-offset: 3px;
	}
	.fact:hover,
	.fact.on {
		background: var(--color-sand);
	}
	.fact-text {
		border-radius: 3px;
		box-decoration-break: clone;
		transition: background-color 150ms var(--ease-quick);
	}
	.fact.on .fact-text {
		background: var(--color-orange);
	}
	@media (prefers-reduced-motion: reduce) {
		.fact,
		.fact-text {
			transition: none;
		}
	}
</style>
