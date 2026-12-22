<script lang="ts">
	let { title, note }: { title: string; note: string } = $props();
</script>

<svelte:head><title>{title} | Rizzume</title></svelte:head>

<div class="flex flex-1 flex-col">
	<div
		class="relative mx-auto flex w-full max-w-app flex-1 flex-col border-x px-4 py-10 lg:px-6 lg:py-14"
	>
		<h1 class="heading-page">{title}</h1>
		<p class="mt-4 text-lg text-muted">{note}</p>
	</div>
</div>
