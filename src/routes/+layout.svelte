<script lang="ts">
	import './layout.css';
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import AppNav from '#lib/components/AppNav.svelte';
	import { provideNavCount } from '#lib/nav-count.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	provideNavCount();
	// The landing page brings its own header, main and footer; every app screen shares the nav.
	const isLanding = $derived(page.route.id === '/');
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<link
		rel="preload"
		href="/fonts/host-grotesk-latin.woff2"
		as="font"
		type="font/woff2"
		crossorigin="anonymous"
	/>
</svelte:head>

{#if isLanding}
	{@render children()}
{:else}
	<div class="flex min-h-dvh flex-col">
		<AppNav />
		<main class="flex flex-1 flex-col pb-[calc(var(--app-bar)+env(safe-area-inset-bottom))]">
			{@render children()}
		</main>
	</div>
{/if}
