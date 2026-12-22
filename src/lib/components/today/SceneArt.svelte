<script lang="ts">
	import type { Scene } from '#lib/today.js';

	// Decorative hills and one landmark per scene. Colours come from the parent's data-scene vars.
	let { scene, class: className = '' }: { scene: Scene; class?: string } = $props();
</script>

<svg
	viewBox="0 0 1000 300"
	preserveAspectRatio="xMidYMax slice"
	class={className}
	aria-hidden="true"
	focusable="false"
>
	<!-- Landmarks are drawn standing on y=250, then scaled down onto the far hill. -->
	<g style="fill: var(--landmark)" transform="translate(845 140) scale(0.7) translate(-720 -250)">
		{#if scene === 'morning'}
			<path d="M660 250V140a60 60 0 0 1 120 0v110h-30V148a30 30 0 0 0-60 0v102z" />
		{:else if scene === 'dusk'}
			<path d="M650 250v-50h20v-40h20v-40h20V90h20v30h20v40h20v40h20v50z" />
		{:else if scene === 'mint'}
			<path d="M705 250l15-190 15 190z" />
			<circle cx="720" cy="125" r="30" />
		{:else if scene === 'lilac'}
			<path d="M660 250v-80a60 60 0 0 1 120 0v80z" />
			<rect x="716" y="84" width="8" height="30" />
		{:else}
			<rect x="682" y="125" width="16" height="125" />
			<rect x="712" y="80" width="16" height="170" />
			<rect x="742" y="145" width="16" height="105" />
		{/if}
	</g>
	<path d="M0 150C180 75 360 95 520 125S820 65 1000 105V300H0z" style="fill: var(--hill-far)" />
	<path d="M0 220C200 168 380 198 560 228S860 188 1000 200V300H0z" style="fill: var(--hill-near)" />
</svg>
