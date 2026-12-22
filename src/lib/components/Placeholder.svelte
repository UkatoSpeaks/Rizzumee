<script lang="ts">
	import PageHead from './PageHead.svelte';

	let { title, line }: { title: string; line: string } = $props();
</script>

<svelte:head><title>{title} | Rizzume</title></svelte:head>

<div class="flex flex-1 flex-col">
	<PageHead {title} {line} />
	<div class="mx-auto w-full max-w-app flex-1 border-x px-4 py-10 lg:px-8">
		<p class="text-muted">Not built yet. This screen comes in a later step.</p>
	</div>
</div>
