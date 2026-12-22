<script lang="ts">
	// The mark's three shapes, set apart: a startup, a draft, done. Decorative only.
	let { class: className = '' }: { class?: string } = $props();
</script>

<svg
	width="168"
	height="64"
	viewBox="0 0 168 64"
	class={className}
	aria-hidden="true"
	focusable="false"
>
	<rect x="0" y="8" width="48" height="48" class="fill-ink" />
	<path d="M64 56a32 32 0 0 1 64 0z" class="fill-sky" />
	<circle cx="156" cy="44" r="12" class="fill-ink" />
</svg>
