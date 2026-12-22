<script lang="ts">
	// The Rizzume mark: an envelope in 2-3 flat shapes that reads at 24px.
	// shortcut: three candidates live here until the owner picks one; then delete the other two.
	//   a: ink envelope, sky flap (closed)   b: sky envelope, ink flap, ink dot (new mail)
	//   c: open envelope, ink flap raised over a sky body
	let {
		size = 24,
		variant = 'a',
		class: className = ''
	}: { size?: number; variant?: 'a' | 'b' | 'c'; class?: string } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	class={className}
	aria-hidden="true"
	focusable="false"
>
	{#if variant === 'a'}
		<rect x="2" y="5" width="20" height="15" rx="2" class="fill-ink" />
		<path d="M2.6 5.6 12 13.5l9.4-7.9z" class="fill-sky" />
	{:else if variant === 'b'}
		<rect x="2" y="6" width="18" height="14" rx="1.5" class="fill-sky" />
		<path d="M2 6h18l-9 8z" class="fill-ink" />
		<circle cx="20" cy="5.5" r="3.5" stroke-width="1.5" class="fill-ink stroke-paper" />
	{:else}
		<path d="M3 11 12 3l9 8z" class="fill-ink" />
		<rect x="3" y="11" width="18" height="10" class="fill-sky" />
		<path d="M3 11h18l-9 6z" class="fill-ink" />
	{/if}
</svg>
