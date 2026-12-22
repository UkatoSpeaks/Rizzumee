<script lang="ts">
	import type { Draft, Fact } from '#lib/types/index.js';
	import { tornClip } from '#lib/components/landing/torn.js';

	let {
		draft,
		opening,
		activeFact = $bindable(),
		onfind
	}: {
		draft: Draft;
		/** The opening as edited now, to say which facts it still uses. */
		opening: string;
		activeFact: number | null;
		/** Selects the fact's words in the opening. */
		onfind: (index: number) => void;
	} = $props();

	const used = (quote: string | null) =>
		quote !== null && opening.toLowerCase().includes(quote.toLowerCase());
	// Keep each fact's index: the email's highlights point at facts by index.
	const indexed = $derived(draft.facts.map((fact, i) => ({ fact, i })));
	const inEmail = $derived(indexed.filter((x) => used(x.fact.quote)));
	const unused = $derived(indexed.filter((x) => !used(x.fact.quote)));
</script>

{#snippet clipping(fact: Fact, i: number, isUsed: boolean)}
	<li>
		<button
			type="button"
			class={['fact', { on: activeFact === i }]}
			style="clip-path: {tornClip(11 + i * 7, 4)}; rotate: {i % 2 ? 0.6 : -0.6}deg"
			aria-describedby={isUsed ? undefined : `fact-use-${i}`}
			onfocus={() => (activeFact = i)}
			onblur={() => (activeFact = null)}
			onmouseenter={() => (activeFact = i)}
			onmouseleave={() => (activeFact = null)}
			onclick={() => isUsed && onfind(i)}
		>
			<span class="fact-text">{fact.text}</span>
		</button>
		<p class="mt-1.5 text-sm">
			<!-- eslint-disable svelte/no-navigation-without-resolve -- external source link -->
			<a
				class="underline underline-offset-4"
				href={fact.sourceUrl}
				target="_blank"
				rel="noopener noreferrer"
			>
				{fact.sourceName}
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		</p>
		{#if !isUsed}
			<p id="fact-use-{i}" class="text-sm text-muted">Not used in this email</p>
		{/if}
	</li>
{/snippet}

<div class="px-4 py-5 lg:px-5">
	<h2 class="font-medium">Where this came from</h2>
	{#if inEmail.length > 0}
		<p class="mt-1 text-sm text-muted">Point at a fact to see its words in the email.</p>
		<ul class="facts mt-4">
			{#each inEmail as { fact, i } (fact.text)}
				{@render clipping(fact, i, true)}
			{/each}
		</ul>
	{:else}
		<p class="mt-1 text-sm">No saved fact is quoted in the email right now.</p>
	{/if}

	{#if unused.length > 0}
		<details class="mt-5">
			<summary class="cursor-pointer text-sm font-medium">
				<span class="tnum">{unused.length}</span>
				more {unused.length === 1 ? 'fact' : 'facts'}
			</summary>
			<ul class="facts mt-4">
				{#each unused as { fact, i } (fact.text)}
					{@render clipping(fact, i, false)}
				{/each}
			</ul>
		</details>
	{/if}

	<p class="mt-5 border-t pt-4 text-sm">
		<span class="text-muted">Email address:</span>
		{draft.contact.emailSource}
	</p>
</div>

<style>
	.facts {
		display: grid;
		gap: 1rem;
	}
	/* A small newspaper clipping: the one material shared with the landing page. */
	.fact {
		display: block;
		width: 100%;
		padding: 10px 14px 14px;
		background: var(--color-newsprint);
		color: var(--color-ink);
		font-family: var(--font-news);
		font-size: var(--text-base);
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
