<script lang="ts">
	import type { Decision, Startup } from '#lib/types/index.js';
	import { formatAmount } from '#lib/format.js';
	import { sceneFor } from '#lib/today.js';

	let {
		undecided,
		decided,
		decisions,
		selectedId,
		onselect
	}: {
		undecided: Startup[];
		decided: Startup[];
		decisions: Readonly<Record<string, Decision>>;
		selectedId: string | null;
		onselect: (id: string) => void;
	} = $props();
</script>

<div>
	<div class="flex items-baseline justify-between gap-4 border-b px-4 py-4 lg:px-6">
		<h2 class="label">Up next</h2>
		<p class="text-sm text-muted max-lg:hidden">
			<span class="kbd">↑</span> <span class="kbd">↓</span> to move
		</p>
	</div>

	{#if undecided.length > 0}
		<ul>
			{#each undecided as s (s.id)}
				{const active = $derived(s.id === selectedId)}
				<li class="border-b">
					<button
						type="button"
						aria-current={active ? 'true' : undefined}
						onclick={() => onselect(s.id)}
						class="group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-3 border-l-[3px] px-4 py-4 text-left transition-colors duration-150 ease-quick focus-visible:-outline-offset-2 lg:px-6 {active
							? 'border-ink bg-sand'
							: 'border-transparent hover:bg-newsprint'}"
					>
						<span
							data-scene={sceneFor(s.id)}
							class="scene-swatch size-4 shrink-0 translate-y-1 self-start"
							aria-hidden="true"
						></span>
						<span class="line-clamp-2 text-md font-medium break-words text-ink">{s.name}</span>
						<span class="tnum text-lg font-medium text-ink" aria-label="score {s.score} out of 100">
							{s.score}
						</span>
						<span
							class="col-span-2 col-start-2 mt-0.5 text-sm {active
								? 'text-ink'
								: 'text-muted group-hover:text-ink'}"
						>
							{s.round}, {formatAmount(s.amountUsd)}
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="border-b px-4 py-4 text-muted lg:px-6">Nothing left to check.</p>
	{/if}

	{#if decided.length > 0}
		<h2 class="label border-b px-4 pt-6 pb-3 lg:px-6">Decided</h2>
		<ul>
			{#each decided as s (s.id)}
				<li
					class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b px-4 py-3 lg:px-6"
				>
					<span class="min-w-0 break-words text-muted">{s.name}</span>
					{#if decisions[s.id] === 'kept'}
						<span class="text-sm font-medium text-green">Kept, waiting for research</span>
					{:else}
						<span class="text-sm text-muted">Skipped</span>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>
