<script lang="ts">
	import type { Draft, Startup } from '#lib/types/index.js';

	let {
		drafts,
		startups,
		selectedId,
		onselect
	}: {
		drafts: Draft[];
		startups: Startup[];
		selectedId: string | null;
		onselect: (id: string) => void;
	} = $props();

	const nameOf = (d: Draft) => startups.find((s) => s.id === d.startupId)?.name ?? d.startupId;
</script>

<!-- A row of tab-like buttons from 768px, a ruled column from 1024px. Phones use the pager instead. -->
<div class="max-md:hidden">
	<h2 class="label border-b px-4 py-3 max-lg:sr-only lg:px-5">Drafts waiting</h2>
	<ul class="flex overflow-x-auto lg:block">
		{#each drafts as d (d.id)}
			{const active = $derived(d.id === selectedId)}
			<li class="shrink-0 border-r lg:border-r-0 lg:border-b">
				<button
					type="button"
					aria-current={active ? 'true' : undefined}
					onclick={() => onselect(d.id)}
					class="group grid w-full border-l-[3px] px-4 py-2.5 text-left transition-colors duration-150 ease-quick focus-visible:-outline-offset-2 lg:px-5 {active
						? 'border-ink bg-sand'
						: 'border-transparent hover:bg-newsprint'}"
				>
					<span class="font-medium break-words text-ink">{nameOf(d)}</span>
					<span class="text-sm {active ? 'text-ink' : 'text-muted group-hover:text-ink'}">
						{d.contact.name}
					</span>
				</button>
			</li>
		{/each}
	</ul>
</div>
