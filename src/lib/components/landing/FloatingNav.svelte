<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import Mark from '#lib/components/Mark.svelte';

	// Appears once the hero (and its own nav) has scrolled away.
	let shown = $state(false);

	onMount(() => {
		const hero = document.querySelector('.hero');
		if (!hero) return;
		const io = new IntersectionObserver(([entry]) => (shown = !entry.isIntersecting), {
			rootMargin: '-64px 0px 0px 0px'
		});
		io.observe(hero);
		return () => io.disconnect();
	});
</script>

<div class={['floating-nav', { shown }]} inert={!shown}>
	<nav
		aria-label="Page"
		class="flex h-12 items-center gap-4 rounded-full border border-ink bg-paper py-1 pr-1 pl-4 sm:gap-5"
	>
		<a href={resolve('/')} class="flex items-center gap-1.5 font-medium">
			<Mark size={20} />
			<span>Rizzume</span>
		</a>
		<a href="#how" class="text-sm font-medium hover:underline max-sm:hidden">How it works</a>
		<a href="#faq" class="text-sm font-medium hover:underline max-sm:hidden">FAQ</a>
		<Button href={resolve('/today')} variant="primary" size="sm">Open Rizzume</Button>
	</nav>
</div>

<style>
	.floating-nav {
		position: fixed;
		z-index: 50;
		top: 0.75rem;
		left: 50%;
		translate: -50% 0;
		transition:
			opacity 200ms var(--ease-quick),
			transform 200ms var(--ease-quick),
			visibility 0s linear 200ms;
	}
	/* Hidden only when the script that reveals it runs; with no JS the hero nav has the same links. */
	:global(html:not(.js)) .floating-nav {
		display: none;
	}
	:global(html.js) .floating-nav:not(.shown) {
		opacity: 0;
		transform: translateY(-1rem);
		visibility: hidden;
	}
	.floating-nav.shown {
		opacity: 1;
		transform: none;
		visibility: visible;
		transition:
			opacity 200ms var(--ease-quick),
			transform 200ms var(--ease-quick);
	}
	@media (prefers-reduced-motion: reduce) {
		.floating-nav,
		.floating-nav.shown {
			transition: none;
		}
	}
</style>
