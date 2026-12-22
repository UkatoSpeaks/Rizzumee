<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Mark from './Mark.svelte';
	import { app, settings } from '#lib/state/app.svelte.js';

	const links = $derived([
		{ href: resolve('/today'), label: 'Today', count: app.undecided.length },
		{ href: resolve('/review'), label: 'Review', count: app.draftsWaiting },
		{ href: resolve('/pipeline'), label: 'Pipeline', count: null },
		{ href: resolve('/stats'), label: 'Stats', count: null },
		{ href: resolve('/settings'), label: 'Settings', count: null }
	]);

	const isCurrent = (href: string) => page.url.pathname.startsWith(href);
</script>

{#snippet navLinks(cellClass: string)}
	{#each links as link (link.href)}
		<!-- eslint-disable svelte/no-navigation-without-resolve -- link.href is already resolved above -->
		<a
			href={link.href}
			aria-current={isCurrent(link.href) ? 'page' : undefined}
			class="{cellClass} flex items-center justify-center gap-1.5 border-l text-sm transition-colors duration-150 ease-quick hover:bg-periwinkle hover:text-ink aria-[current=page]:bg-sky aria-[current=page]:text-ink {isCurrent(
				link.href
			)
				? ''
				: 'text-muted'}"
		>
			<span class="font-medium">{link.label}</span>
			{#if link.count !== null}
				<span class="tnum" aria-label="{link.count} waiting">{link.count}</span>
			{/if}
		</a>
		<!-- eslint-enable svelte/no-navigation-without-resolve -->
	{/each}
{/snippet}

<header class="border-b">
	<div class="relative mx-auto w-full max-w-app border-x">
		<div class="flex h-14 items-stretch">
			<a href={resolve('/today')} class="flex items-center gap-2 px-4 text-lg font-medium lg:px-8">
				<Mark />
				<span>Rizzume</span>
			</a>

			<nav aria-label="Main" class="hidden lg:flex">
				{@render navLinks('px-5')}
			</nav>

			<div class="ml-auto flex items-center gap-3 border-l px-4 lg:px-6">
				<p class="text-sm">
					{#if app.sendsLeft > 0}
						<span class="tnum font-medium">{app.sendsLeft}</span>
						<span class="text-muted">{app.sendsLeft === 1 ? 'send left' : 'sends left'}</span>
					{:else}
						<span class="font-medium">No sends left</span>
					{/if}
					<span class="text-muted max-sm:hidden">today</span>
				</p>
				{#if settings.dryRun}
					<span
						class="inline-flex h-6 items-center rounded-full bg-navy px-2.5 text-label font-medium tracking-[0.04em] text-paper"
					>
						DRY RUN<span class="sr-only">: approved emails are logged, not sent</span>
					</span>
				{/if}
			</div>
		</div>

		<nav aria-label="Main" class="grid h-12 grid-cols-5 border-t lg:hidden">
			{@render navLinks('first:border-l-0 min-w-0 px-1')}
		</nav>

		<span class="grid-dot top-full left-0 max-[81.25rem]:hidden" aria-hidden="true"></span>
		<span class="grid-dot top-full left-full max-[81.25rem]:hidden" aria-hidden="true"></span>
	</div>
</header>
