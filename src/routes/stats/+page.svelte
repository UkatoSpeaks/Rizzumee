<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import PageHead from '#lib/components/PageHead.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** Fewer sent emails than this cannot say whether the email works. */
	const ENOUGH = 20;
	const s = $derived(data.stats);
	const tiles = $derived(
		s
			? [
					{ label: 'Sent', value: String(s.sent) },
					{ label: 'Replies', value: String(s.replies) },
					{ label: 'Reply rate', value: s.replyRate === null ? '–' : `${s.replyRate}%` },
					{ label: 'Interviews', value: String(s.interviews) },
					{ label: 'Bounces', value: String(s.bounces) }
				]
			: []
	);
</script>

<svelte:head><title>Stats | Rizzume</title></svelte:head>

<div class="flex flex-1 flex-col">
	<PageHead title="Stats" line="How the emails are doing, and what is left in the free tiers." />

	<div class="mx-auto w-full max-w-app flex-1 border-x">
		{#if data.loadError || !s}
			<div class="px-4 py-12 lg:px-8" role="alert">
				<h2 class="heading-panel">Stats did not load</h2>
				<p class="mt-3 max-w-[52ch] text-lg">
					The database did not answer. Start it with docker compose up -d, then try again.
				</p>
				<Button href={resolve('/stats')} variant="outline" class="mt-6">Try again</Button>
			</div>
		{:else}
			<dl class="grid grid-cols-2 border-b sm:grid-cols-5">
				{#each tiles as t, i (t.label)}
					<div
						class="border-b px-4 py-5 sm:border-b-0 lg:px-8 {i % 2 === 0
							? 'border-r'
							: ''} sm:border-r sm:last:border-r-0"
					>
						<dt class="text-sm text-muted">{t.label}</dt>
						<dd class="tnum mt-1 text-3xl leading-none font-medium">{t.value}</dd>
					</div>
				{/each}
			</dl>
			<p class="border-b px-4 py-4 lg:px-8">
				{#if s.sent < ENOUGH}
					<span class="font-medium">Too early to judge.</span>
					{s.sent} of {ENOUGH} emails sent. Reply rates on fewer than {ENOUGH} say little.
				{:else}
					Based on {s.sent} first emails. Follow-ups are not counted.
				{/if}
			</p>
			<section class="px-4 py-6 lg:px-8" aria-labelledby="credits-title">
				<h2 id="credits-title" class="text-lg font-medium">Credits left</h2>
				<ul class="mt-3 grid gap-1">
					{#each data.budget as b (b.name)}
						<li class={b.warn ? 'font-medium' : ''}>
							{b.text}{#if b.warn && !b.error}. Over 80% used.{/if}
							{#if b.error}<span class="block text-sm font-normal text-muted">{b.error}</span>{/if}
						</li>
					{:else}
						<li class="text-muted">No paid-capable finder is connected.</li>
					{/each}
					{#each data.ai as a (a.name)}
						<li class={a.used >= a.limit * 0.8 ? 'font-medium' : ''}>
							{a.name}: {a.limit - a.used} of {a.limit} free requests left today
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	</div>
</div>
