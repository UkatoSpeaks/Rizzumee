<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Mark from './Mark.svelte';
	import { useNavCount } from '#lib/nav-count.svelte.js';

	// Counts come from the layout load; null when the database is down.
	const nav = $derived(page.data.nav ?? null);
	const sendsLeft = $derived(nav?.sendsLeft ?? 0);
	// Pick startups publishes its own count, so the pill never lags behind the page.
	const pageCount = useNavCount();

	// The workflow, in the order the owner works through it. A count shows only when something waits.
	const steps = $derived([
		{
			n: 1,
			href: resolve('/today'),
			label: 'Pick startups',
			count: pageCount?.toCheck ?? nav?.toCheck ?? 0
		},
		{
			n: 2,
			href: resolve('/review'),
			label: 'Check emails',
			count: nav?.draftsWaiting ?? 0
		},
		{ n: 3, href: resolve('/pipeline'), label: 'Track replies', count: nav?.waitingReply ?? 0 }
	]);
	const extras = [
		{ href: resolve('/stats'), label: 'Stats' },
		{ href: resolve('/settings'), label: 'Settings' }
	];

	const isCurrent = (href: string) => page.url.pathname.startsWith(href);

	let menuOpen = $state(false);
	$effect(() => {
		void page.url.pathname;
		menuOpen = false;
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
				{#if step.count > 0}<span class="tnum">{step.count}</span> waiting{/if}
			</span>
		{:else}
			{#if step.count > 0}
				<span class="count tnum">{step.count}<span class="sr-only"> waiting</span></span>
			{/if}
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
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/each}
{/snippet}

<header class="border-b">
	<div class="relative mx-auto flex h-14 w-full max-w-app items-center gap-6 px-4 lg:px-8">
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

			{#if nav}
				<p class="text-sm whitespace-nowrap max-sm:hidden">
					{#if sendsLeft > 0}
						<span class="tnum font-medium">{sendsLeft}</span>
						{sendsLeft === 1 ? 'email left today' : 'emails left today'}
					{:else}
						<span class="font-medium">No emails left today</span>
					{/if}
				</p>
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
					{#if nav}
						<p class="border-t pt-3 text-sm sm:hidden">
							<span class="tnum font-medium">{sendsLeft}</span>
							{sendsLeft === 1 ? 'email left' : 'emails left'} today
						</p>
					{/if}
				</nav>
			</details>
		</div>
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
