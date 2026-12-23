<script lang="ts">
	import type { PastedFact, Startup } from '#lib/types/index.js';
	import { resolve } from '$app/paths';
	import { amountOf } from '#lib/format.js';
	import { tornClip } from '#lib/components/landing/torn.js';
	import { SAVED_STEP_LABEL, savedStep } from '#lib/steps.js';

	let {
		next,
		saved,
		skipped,
		onselect,
		onaddfact,
		onremove,
		onbringback
	}: {
		/** The other startups left today, best match first (the one on the desk is not here). */
		next: Startup[];
		/** Your startups: kept and not yet sent, closest to sending first. */
		saved: Startup[];
		skipped: Startup[];
		onselect: (id: string) => void;
		/** Saves a fact the user pasted. Resolves to an error message or null. */
		onaddfact: (id: string, fact: PastedFact) => Promise<string | null>;
		/** Remove and Bring back resolve to an error message or null. */
		onremove: (id: string) => Promise<string | null>;
		onbringback: (id: string) => Promise<string | null>;
	} = $props();

	let removed = $state<{ id: string; name: string } | null>(null);
	let listError = $state('');
	let moving = $state<string | null>(null);

	async function act(id: string, run: (id: string) => Promise<string | null>) {
		moving = id;
		listError = (await run(id)) ?? '';
		moving = null;
		return !listError;
	}
	async function remove(s: Startup) {
		if (await act(s.id, onremove)) removed = { id: s.id, name: s.name };
	}
	async function bringBack(id: string) {
		if ((await act(id, onbringback)) && removed?.id === id) removed = null;
	}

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

	const roundLine = (s: Startup) =>
		[s.round ?? 'Round not known', amountOf(s)].filter(Boolean).join(', ');
</script>

<div class="grid gap-10">
	{#if next.length > 0}
		<section aria-labelledby="next-up">
			<div class="flex items-baseline justify-between gap-4">
				<h2 id="next-up" class="font-medium">Next up</h2>
				<p class="text-sm text-muted max-lg:hidden">
					<span class="kbd">↑</span> <span class="kbd">↓</span> to move
				</p>
			</div>
			<ul class="mt-4 grid gap-3">
				{#each next as s, i (s.id)}
					<li class="mini" style="--r: {i % 2 ? 1.2 : -1.2}deg">
						<button type="button" class="mini-button" onclick={() => onselect(s.id)}>
							<span class="clip mini-clip" style="clip-path: {tornClip(31 + i * 13, 4)}">
								<span class="news-head line-clamp-2 block break-words">{s.name}</span>
								<span class="mini-round">
									{roundLine(s)}{#if s.isSample}, sample{/if}
								</span>
								<span class="mottle"></span>
							</span>
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<section aria-labelledby="your-startups">
		<h2 id="your-startups" class="font-medium">Your startups</h2>
		<p class="sr-only" role="status" aria-live="polite">
			{removed ? `Removed ${removed.name}.` : listError}
		</p>
		{#if removed}
			<p class="mt-2 flex flex-wrap items-baseline gap-x-3 text-sm">
				<span aria-hidden="true">Removed {removed.name}.</span>
				<button
					type="button"
					class="font-medium underline"
					disabled={moving !== null}
					onclick={() => removed && bringBack(removed.id)}
				>
					Undo
				</button>
			</p>
		{/if}
		{#if listError}<p class="mt-2 text-sm" role="alert">{listError}</p>{/if}
		{#if saved.length === 0}
			<p class="mt-2 text-sm text-muted">Startups you keep stay here until you send their email.</p>
		{:else}
			<ul class="mt-2">
				{#each saved as s (s.id)}
					{const step = $derived(savedStep(s))}
					<li class="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b py-3">
						<span class="min-w-0 flex-1 basis-40">
							<span class="block break-words">{s.name}</span>
							<span class="block text-sm text-muted">
								{roundLine(s)}{#if s.isSample}, sample{/if}
							</span>
						</span>
						{#if step === 'check'}
							<a class="text-sm font-medium underline" href={resolve('/review')}>
								{SAVED_STEP_LABEL.check}
							</a>
						{:else if step !== 'fact'}
							<a
								class="text-sm font-medium underline"
								href="{resolve('/startups/[id]', { id: s.id })}?step={step}"
							>
								{SAVED_STEP_LABEL[step]}
							</a>
						{/if}
						<button
							type="button"
							class="text-sm text-muted underline"
							aria-label="Remove {s.name}"
							disabled={moving !== null}
							onclick={() => remove(s)}
						>
							Remove
						</button>
						{#if step === 'fact'}
							<details class="basis-full text-sm">
								<summary class="cursor-pointer font-medium underline">Add a fact</summary>
								<form class="grid gap-2 pt-2" onsubmit={(e) => submitFact(e, s.id)}>
									<p class="text-muted">
										Nothing we found is good enough to open an email with. Paste a recent funding,
										product, hiring or technical detail and where it comes from.
									</p>
									{#if s.lastError}<p role="alert">{s.lastError}</p>{/if}
									<label class="grid gap-1">
										<span class="font-medium">What you found</span>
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
										{saving === s.id ? 'Saving…' : 'Add it'}
									</button>
								</form>
							</details>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	{#if skipped.length > 0}
		<details class="text-sm">
			<summary class="cursor-pointer font-medium underline">
				Skipped <span class="tnum">({skipped.length})</span>
			</summary>
			<ul class="mt-2">
				{#each skipped as s (s.id)}
					<li class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b py-2">
						<span class="min-w-0 break-words">{s.name}</span>
						<button
							type="button"
							class="font-medium underline"
							aria-label="Bring back {s.name}"
							disabled={moving !== null}
							onclick={() => bringBack(s.id)}
						>
							Bring back
						</button>
					</li>
				{/each}
			</ul>
		</details>
	{/if}
</div>

<style>
	.mini {
		filter: drop-shadow(0 3px 4px color-mix(in srgb, var(--color-ink) 16%, transparent));
	}
	.mini-button {
		display: block;
		width: 100%;
		text-align: left;
		transition: transform 150ms var(--ease-quick);
	}
	.mini-button:hover {
		transform: translateY(-2px);
	}
	.mini-button:active {
		transform: translateY(0);
	}
	.mini-clip {
		--u: 1px;
		display: block;
		padding: 0.9rem 1rem 1rem;
	}
	.mini-clip :global(.news-head) {
		font-size: 19px;
	}
	.mini-round {
		position: relative;
		display: block;
		margin-top: 0.25rem;
		font-family: var(--font-sans);
		font-size: var(--text-sm);
	}
</style>
