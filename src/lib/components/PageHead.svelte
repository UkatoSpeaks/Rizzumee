<script lang="ts">
	import type { Snippet } from 'svelte';

	// Every app page opens the same way: where you are, and what to do here.
	let { title, line, children }: { title: string; line: string; children?: Snippet } = $props();
</script>

<section class="border-b" aria-labelledby="page-title">
	<div
		class="mx-auto flex w-full max-w-app flex-wrap items-end gap-x-8 gap-y-2 border-x px-4 py-4 lg:px-8"
	>
		<div class="mr-auto min-w-0">
			<h1 id="page-title" class="text-xl leading-tight font-medium tracking-[-0.015em]">
				{title}
			</h1>
			<p class="mt-0.5">{line}</p>
		</div>
		{@render children?.()}
	</div>
</section>
