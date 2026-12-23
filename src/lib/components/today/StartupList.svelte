<script lang="ts">
	import type { Decision, PastedFact, Startup } from '#lib/types/index.js';
	import { resolve } from '$app/paths';
	import { amountOf } from '#lib/format.js';
	import { sceneFor } from '#lib/today.js';

	let {
		undecided,
		decided,
		decisions,
		selectedId,
		onselect,
		onaddfact
	}: {
		undecided: Startup[];
		decided: Startup[];
		decisions: Readonly<Record<string, Decision>>;
		selectedId: string | null;
		onselect: (id: string) => void;
		/** Saves a fact the user pasted. Resolves to an error message or null. */
		onaddfact: (id: string, fact: PastedFact) => Promise<string | null>;
	} = $props();

	const KINDS: { value: PastedFact['kind']; label: string }[] = [
		{ value: 'funding', label: 'Funding' },
		{ value: 'product', label: 'Product or launch' },
		{ value: 'hiring', label: 'Hiring' },
		{ value: 'technical', label: 'Technical problem' },
		{ value: 'customer', label: 'Customer' }
	];
	let factError = $state<Record<string, string>>({});
	let saving = $state<string | null>(null);

	async function submitFact(e: SubmitEvent & { currentTarget: HTMLFormElement }, id: string) {
		e.preventDefault();
		const form = new FormData(e.currentTarget);
		const field = (k: string) => {
			const v = form.get(k);
			return typeof v === 'string' ? v : '';
		};
		saving = id;
		factError[id] =
			(await onaddfact(id, {
				text: field('text'),
				sourceUrl: field('sourceUrl'),
				kind: field('kind') as PastedFact['kind']
			})) ?? '';
		saving = null;
	}

	const money = (s: Startup) =>
		[
			s.round ?? 'Round unknown',
			amountOf(s),
			s.domain ? null : s.websiteGuess ? 'Is this their site?' : 'Needs website'
		]
			.filter(Boolean)
			.join(', ');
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
						<span class="line-clamp-2 text-md font-medium break-words text-ink">
							{s.name}{#if s.isSample}<span class="ml-2 text-label font-normal text-muted">
									Sample
								</span>{/if}
						</span>
						<span class="tnum text-lg font-medium text-ink" aria-label="score {s.score} out of 100">
							{s.score}
						</span>
						<span
							class="col-span-2 col-start-2 mt-0.5 text-sm {active
								? 'text-ink'
								: 'text-muted group-hover:text-ink'}"
						>
							{money(s)}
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
					{#if decisions[s.id] === 'skipped'}
						<span class="text-sm text-muted">Skipped</span>
					{:else if s.status === 'needs_fact'}
						<span class="text-sm font-medium">Kept, needs a better fact</span>
						<form class="grid basis-full gap-2 pt-2 text-sm" onsubmit={(e) => submitFact(e, s.id)}>
							<p class="text-muted">
								No fact was good enough to open an email with. Paste a recent funding, product,
								hiring or technical fact and where it comes from.
							</p>
							{#if s.lastError}<p role="alert">{s.lastError}</p>{/if}
							<label class="grid gap-1">
								<span class="font-medium">Fact</span>
								<textarea class="field py-2" rows="2" required name="text"></textarea>
							</label>
							<label class="grid gap-1">
								<span class="font-medium">Source link</span>
								<input
									class="field"
									type="text"
									inputmode="url"
									autocomplete="off"
									placeholder="https://"
									required
									name="sourceUrl"
								/>
							</label>
							<label class="grid gap-1">
								<span class="font-medium">Kind</span>
								<select class="field" name="kind">
									{#each KINDS as k (k.value)}<option
											value={k.value}
											selected={k.value === 'product'}
										>
											{k.label}
										</option>{/each}
								</select>
							</label>
							{#if factError[s.id]}<p role="alert">{factError[s.id]}</p>{/if}
							<button
								type="submit"
								class="justify-self-start font-medium underline"
								disabled={saving === s.id}
							>
								{saving === s.id ? 'Saving…' : 'Add fact'}
							</button>
						</form>
					{:else}
						<a
							class="text-sm font-medium underline underline-offset-4"
							href={resolve('/startups/[id]', { id: s.id })}
						>
							{s.status === 'drafted' ? 'Kept, draft written' : 'Choose a person'}
						</a>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>
