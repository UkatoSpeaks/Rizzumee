<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Mark from './Mark.svelte';
	import { app, settings } from '#lib/state/app.svelte.js';

	// The workflow, in the order the owner works through it. A count shows only when something waits.
	const steps = $derived([
		{
			n: 1,
			href: resolve('/today'),
			label: 'Pick startups',
			count: app.undecided.length,
			soon: false
		},
		{
			n: 2,
			href: resolve('/review'),
			label: 'Check emails',
			count: app.draftsWaiting,
			soon: false
		},
		{ n: 3, href: resolve('/pipeline'), label: 'Track replies', count: 0, soon: true }
	]);
	const extras = [
		{ href: resolve('/stats'), label: 'Stats', soon: true },
		{ href: resolve('/settings'), label: 'Settings', soon: true }
	];

	const isCurrent = (href: string) => page.url.pathname.startsWith(href);

	let tipOpen = $state(false);
	let tipBox = $state<HTMLElement | null>(null);
	// Touch browsers may not focus a tapped button, so blur alone cannot close the tip.
	const closeTipOutside = (e: PointerEvent) => {
		if (tipOpen && tipBox && !tipBox.contains(e.target as Node)) tipOpen = false;
	};
	let menuOpen = $state(false);
	$effect(() => {
		void page.url.pathname;
		menuOpen = false;
		tipOpen = false;
	});
</script>

{#snippet stepLink(step: (typeof steps)[number], compact: boolean)}
	{const current = $derived(isCurrent(step.href))}
	<!-- eslint-disable svelte/no-navigation-without-resolve -- step.href is already resolved above -->
	<a
		href={step.href}
		aria-current={current ? 'page' : undefined}
		class="group flex items-center text-ink {compact
			? 'h-14 flex-col justify-center gap-0.5 text-sm'
			: 'h-10 gap-1.5 px-1 text-sm xl:text-base'}"
	>
		<span class="flex items-center gap-1.5">
			<!-- The step number is plain text; only a count of waiting items gets the ink pill. -->
			<span class="tnum {current ? 'font-medium' : 'text-muted'}" aria-hidden="true">{step.n}</span>
			<span class="{current ? 'marker font-medium' : 'group-hover:underline'} whitespace-nowrap">
				<span class="sr-only">Step {step.n}: </span>{step.label}
			</span>
		</span>
		{#if compact}
			<!-- Phones: no room for a pill beside the label, so the count reads as words below it. -->
			<span class="text-label text-muted">
				{#if step.count > 0}<span class="tnum">{step.count}</span> waiting{:else if step.soon}Soon{/if}
			</span>
		{:else}
			{#if step.count > 0}
				<span class="count tnum">{step.count}<span class="sr-only"> waiting</span></span>
			{/if}
			{#if step.soon}<span class="text-label text-muted">Soon</span>{/if}
		{/if}
	</a>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->
{/snippet}

{#snippet extraLinks()}
	{#each extras as link (link.href)}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- link.href is already resolved above -->
		<a
			href={link.href}
			aria-current={isCurrent(link.href) ? 'page' : undefined}
			class="flex items-center gap-1.5 text-sm text-muted hover:text-ink hover:underline aria-[current=page]:font-medium aria-[current=page]:text-ink"
		>
			{link.label}
			{#if link.soon}<span class="text-label">Soon</span>{/if}
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/each}
{/snippet}

<svelte:window onpointerdown={closeTipOutside} />

<header class="border-b">
	<div class="relative mx-auto flex h-14 w-full max-w-app items-center gap-6 border-x px-4 lg:px-8">
		<a href={resolve('/')} class="flex shrink-0 items-center gap-2 text-lg font-medium">
			<Mark />
			<span>Rizzume</span>
		</a>

		<nav aria-label="Steps" class="mx-auto max-lg:hidden">
			<ol class="flex items-center gap-3 xl:gap-4">
				{#each steps as step, i (step.href)}
					{#if i > 0}
						<li class="h-px w-5 bg-line-strong xl:w-8" aria-hidden="true"></li>
					{/if}
					<li>{@render stepLink(step, false)}</li>
				{/each}
			</ol>
		</nav>

		<div class="flex items-center gap-4 max-lg:ml-auto xl:gap-5">
			<nav aria-label="More" class="flex items-center gap-5 max-xl:hidden">
				{@render extraLinks()}
			</nav>

			<p class="text-sm whitespace-nowrap max-sm:hidden">
				{#if app.sendsLeft > 0}
					<span class="tnum font-medium">{app.sendsLeft}</span>
					{app.sendsLeft === 1 ? 'send left' : 'sends left'}
				{:else}
					<span class="font-medium">No sends left</span>
				{/if}
			</p>

			{#if settings.dryRun}
				<!-- Hover, focus or tap explains it; Escape hides it (WCAG 1.4.13). -->
				<div
					bind:this={tipBox}
					class="relative"
					role="presentation"
					onmouseenter={() => (tipOpen = true)}
					onmouseleave={() => (tipOpen = false)}
				>
					<button
						type="button"
						class="h-8 rounded-full border border-line-strong px-3 text-sm font-medium whitespace-nowrap"
						aria-describedby="practice-tip"
						onfocus={() => (tipOpen = true)}
						onblur={() => (tipOpen = false)}
						onclick={() => (tipOpen = true)}
						onkeydown={(e) => e.key === 'Escape' && (tipOpen = false)}
					>
						Practice mode
					</button>
					<p
						id="practice-tip"
						role="tooltip"
						class="absolute top-full right-0 z-50 mt-2 w-64 rounded-panel border border-ink bg-paper px-3 py-2 text-sm {tipOpen
							? ''
							: 'hidden'}"
					>
						Nothing is really sent. Approved emails are only saved.
					</p>
				</div>
			{/if}

			<details class="relative xl:hidden" bind:open={menuOpen}>
				<summary
					class="flex h-8 cursor-pointer list-none items-center rounded-full border border-line-strong px-3 text-sm font-medium [&::-webkit-details-marker]:hidden"
				>
					Menu
				</summary>
				<nav
					aria-label="More"
					class="absolute top-full right-0 z-50 mt-2 grid w-48 gap-3 rounded-panel border border-ink bg-paper p-4"
				>
					{@render extraLinks()}
					<p class="border-t pt-3 text-sm sm:hidden">
						<span class="tnum font-medium">{app.sendsLeft}</span>
						{app.sendsLeft === 1 ? 'send left' : 'sends left'} today
					</p>
				</nav>
			</details>
		</div>

		<span class="grid-dot top-full left-0 max-[81.25rem]:hidden" aria-hidden="true"></span>
		<span class="grid-dot top-full left-full max-[81.25rem]:hidden" aria-hidden="true"></span>
	</div>
</header>

<!-- Phones and tablets: the steps live in a bar along the bottom; page actions sit above it. -->
<nav
	aria-label="Steps"
	class="fixed inset-x-0 bottom-0 z-40 border-t bg-paper pb-[env(safe-area-inset-bottom)] lg:hidden"
>
	<ol class="mx-auto grid h-14 max-w-xl grid-cols-3">
		{#each steps as step (step.href)}
			<li class="min-w-0">{@render stepLink(step, true)}</li>
		{/each}
	</ol>
</nav>

<style>
	.count {
		display: inline-grid;
		place-items: center;
		min-width: 20px;
		height: 20px;
		padding-inline: 4px;
		border-radius: 999px;
		background: var(--color-ink);
		color: var(--color-paper);
		font-size: var(--text-label);
		font-weight: 500;
		line-height: 1;
	}
</style>
