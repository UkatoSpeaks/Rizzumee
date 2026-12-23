<script lang="ts">
	import type { Startup } from '#lib/types/index.js';
	import { resolve } from '$app/paths';
	import { amountOf, daysAgo, formatDate } from '#lib/format.js';
	import { sceneFor } from '#lib/today.js';
	import SceneArt from './SceneArt.svelte';
	import WebsiteFix from './WebsiteFix.svelte';

	let { startup }: { startup: Startup } = $props();

	const scene = $derived(sceneFor(startup.id));
	const verdict = $derived(
		startup.score >= 75 ? 'Strong fit' : startup.score >= 50 ? 'Worth a look' : 'Weak fit'
	);
</script>

<article aria-labelledby="focus-name">
	<div
		data-scene={scene}
		class="scene relative isolate flex min-h-[22rem] flex-col overflow-hidden lg:h-[clamp(300px,calc(100dvh-430px),520px)] lg:min-h-0"
	>
		<div class="relative z-10 px-4 pt-8 pb-40 lg:px-8 lg:pt-10 lg:pb-8">
			<h2
				id="focus-name"
				tabindex="-1"
				data-long={startup.name.length > 30 ? '' : undefined}
				class="scene-name outline-offset-4 not-data-long:max-w-[16ch]"
			>
				{startup.name}
			</h2>
			{#if startup.isSample}
				<p class="mt-3 text-sm font-medium">Sample data, made up for practice</p>
			{/if}
			<p class="mt-4 max-w-[36ch] text-lg">
				{startup.description ||
					(startup.researchedAt
						? 'Its site could not be read.'
						: startup.domain
							? 'Not researched yet. Only the funding article is known.'
							: 'No website yet, so it is not researched.')}
			</p>
			<p class="scene-amount tnum mt-5">
				{#if amountOf(startup)}{`${amountOf(startup)} `}{/if}{startup.round ??
					'Round unknown'}{#if startup.fundedAt},
					<span class="whitespace-nowrap">{daysAgo(startup.fundedAt, new Date())}</span>{/if}
			</p>
			{#if amountOf(startup) === null}
				<p class="mt-1 text-md">Amount not disclosed. The pages did not say.</p>
			{/if}
			<p class="mt-4">
				<a
					class="font-medium underline underline-offset-4"
					href={resolve('/startups/[id]', { id: startup.id })}
				>
					Open startup page
				</a>
			</p>
		</div>
		<SceneArt {scene} class="absolute inset-x-0 bottom-0 aspect-[10/3] min-h-36 w-full" />
		<div class="grain absolute inset-0 z-[5]"></div>
	</div>

	{#if !startup.domain && !startup.isSample}
		<WebsiteFix {startup} />
	{/if}

	<div class="grid border-b sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
		<div class="px-4 pt-5 sm:border-r sm:pb-5 lg:px-8">
			<p class="flex items-baseline gap-1.5 whitespace-nowrap">
				<span class="tnum text-3xl leading-none font-medium tracking-[-0.03em] lg:text-score">
					{startup.score}
				</span>
				<span class="text-md text-muted">/ 100</span>
			</p>
			<p class="mt-1.5 font-medium">{verdict}</p>
		</div>
		<div class="min-w-0 px-4 py-5 lg:px-8">
			<h3 class="sr-only">Why this score</h3>
			<ul class="space-y-1.5">
				{#each startup.reasons as reason (reason.text)}
					<li class="flex items-start gap-2.5">
						{#if reason.fits === null}
							<span
								class="mt-0.5 w-3.5 shrink-0 text-center text-sm font-medium text-muted"
								aria-hidden="true"
							>
								?
							</span>
							<span class="sr-only">Unknown:</span>
						{:else if reason.fits}
							<svg viewBox="0 0 16 16" class="mt-1 size-3.5 shrink-0 text-green" aria-hidden="true">
								<path
									d="M2.5 8.5l3.5 3.5 7.5-8"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
								/>
							</svg>
							<span class="sr-only">Fits:</span>
						{:else}
							<svg viewBox="0 0 16 16" class="mt-1 size-3.5 shrink-0 text-muted" aria-hidden="true">
								<path
									d="M3.5 3.5l9 9m0-9l-9 9"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
								/>
							</svg>
							<span class="sr-only">Misses:</span>
						{/if}
						<span class={['min-w-0', { 'text-muted': reason.fits === null }]}>
							{reason.fits === null ? reason.text.replace(/^Unknown: /, '') : reason.text}
							{#if reason.fits === null}<span class="text-sm">(unknown)</span>{/if}
						</span>
					</li>
				{/each}
			</ul>
		</div>
	</div>

	<p class="px-4 py-3 text-sm text-muted lg:px-8">
		{#if startup.location}{startup.location}.{/if}
		{startup.domain ?? 'No website yet'}.
		{#if startup.sourceUrl}
			Source:
			<!-- eslint-disable svelte/no-navigation-without-resolve -- external source link -->
			<a
				href={startup.sourceUrl}
				target="_blank"
				rel="noopener noreferrer"
				class="font-medium underline hover:no-underline"
			>
				{startup.sourceName}<span class="sr-only"> (opens in a new tab)</span>
			</a>{/if}{#if startup.fundedAt}, funded <span class="whitespace-nowrap">
				{formatDate(startup.fundedAt)}
			</span>{/if}.
	</p>
</article>
