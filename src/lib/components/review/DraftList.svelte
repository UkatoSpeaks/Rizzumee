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

<!-- A row of tabs-like buttons from 768px, a ruled column from 1024px. Phones use the pager instead. -->
<div class="max-md:hidden">
	<h2 class="label border-b px-4 py-4 max-lg:sr-only lg:px-6">Drafts waiting</h2>
	<ul class="flex overflow-x-auto lg:block">
		{#each drafts as d (d.id)}
			{const active = $derived(d.id === selectedId)}
			<li class="shrink-0 border-r lg:border-r-0 lg:border-b">
				<button
					type="button"
					aria-current={active ? 'true' : undefined}
					onclick={() => onselect(d.id)}
					class="group grid w-full gap-0.5 px-4 py-3 text-left transition-colors duration-150 ease-quick focus-visible:-outline-offset-2 lg:px-6 lg:py-4 {active
						? 'bg-sky'
						: 'hover:bg-periwinkle'}"
				>
					<span class="text-md font-medium break-words text-ink">{nameOf(d)}</span>
					<span class="text-sm {active ? 'text-ink' : 'text-muted group-hover:text-ink'}">
						{d.contact.name}{d.contact.verified ? '' : ', not verified'}
					</span>
				</button>
			</li>
		{/each}
	</ul>
</div>
