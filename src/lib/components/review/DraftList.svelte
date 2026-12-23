<script lang="ts">
	import type { Draft } from '#lib/types/index.js';

	let {
		drafts,
		selectedId,
		onselect
	}: {
		drafts: Draft[];
		selectedId: string | null;
		onselect: (id: string) => void;
	} = $props();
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
					<span class="font-medium break-words text-ink">
						{d.company}{#if d.isSample}<span
								class="ml-2 text-label font-normal {active ? 'text-ink' : 'text-muted'}"
							>
								Sample
							</span>{/if}
					</span>
					<span class="text-sm {active ? 'text-ink' : 'text-muted group-hover:text-ink'}">
						{d.contact.name || 'Name needed'}
					</span>
					{#if d.channel === 'email' && !d.contact.verified}
						<span class="mt-1 flex items-center gap-1.5 text-label text-ink">
							<span
								class="size-2 shrink-0 rounded-full border border-gold bg-paper"
								aria-hidden="true"
							></span>
							{d.contact.email ? 'Not verified' : 'No email yet'}
						</span>
					{/if}
				</button>
			</li>
		{/each}
	</ul>
</div>
