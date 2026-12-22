<script lang="ts">
	import { onMount } from 'svelte';
	import '#lib/components/landing/landing.css';
	import Hero from '#lib/components/landing/Hero.svelte';
	import FloatingNav from '#lib/components/landing/FloatingNav.svelte';
	import ScenePick from '#lib/components/landing/ScenePick.svelte';
	import SceneFounder from '#lib/components/landing/SceneFounder.svelte';
	import SceneEmail from '#lib/components/landing/SceneEmail.svelte';
	import SceneApprove from '#lib/components/landing/SceneApprove.svelte';
	import SceneFaq from '#lib/components/landing/SceneFaq.svelte';
	import SceneEnd from '#lib/components/landing/SceneEnd.svelte';

	let story = $state<HTMLElement | null>(null);

	onMount(() => {
		if (!story) return;
		let stop: (() => void) | undefined;
		// Loaded on demand: the scroll story is not needed to read the page.
		void import('#lib/components/landing/landing-motion.js')
			.then(({ initLanding }) => {
				if (story) stop = initLanding(story);
			})
			.catch((err: unknown) => console.error('Scroll story failed to start', err));
		return () => stop?.();
	});
</script>

<svelte:head>
	<title>Rizzume | Cold emails to startups that just raised</title>
	<meta
		name="description"
		content="Rizzume turns funding news into cold emails founders actually want to open."
	/>
</svelte:head>

<FloatingNav />

<main bind:this={story}>
	<Hero />
	<ScenePick />
	<SceneFounder />
	<SceneEmail />
	<SceneApprove />
	<SceneFaq />
	<SceneEnd />
</main>
