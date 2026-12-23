<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import { errorText, post } from '#lib/post.js';
	import { rolesFor } from '#lib/steps.js';
	import type { Startup, UsefulPoint } from '#lib/types/index.js';

	// Step 3: the role the email asks for, and the {useful_point} line under "How I can be useful".
	let { startup, factText, ondone }: { startup: Startup; factText: string; ondone: () => void } =
		$props();

	const roles = $derived(rolesFor(`${startup.description} ${factText}`));
	const saved = untrack(() => startup.pitchRole);
	const OWN = '__own';
	const savedIsOwn = saved !== null && !untrack(() => roles).includes(saved);
	let picked = $state(savedIsOwn ? OWN : (saved ?? ''));
	let own = $state(savedIsOwn ? saved : '');
	const role = $derived(picked === OWN ? own.trim() : picked || roles[0]);

	type PointState =
		| { kind: 'loading' }
		| { kind: 'ok'; point: UsefulPoint }
		| { kind: 'none'; reason: string }
		| { kind: 'error'; message: string }
		| { kind: 'off'; was: UsefulPoint | null };
	const start = untrack(() => startup.usefulPoint);
	let point = $state<PointState>(start ? { kind: 'ok', point: { ...start } } : { kind: 'loading' });
	let saving = $state(false);
	let problem = $state('');

	async function suggest(avoid?: string) {
		point = { kind: 'loading' };
		try {
			const out = await post(`/api/startups/${startup.id}`, { action: 'suggest_point', avoid });
			const p = out.point as UsefulPoint | undefined;
			point =
				out.status === 'ok' && p
					? { kind: 'ok', point: p }
					: {
							kind: 'none',
							reason:
								typeof out.reason === 'string'
									? out.reason
									: 'Nothing in your skills honestly fits.'
						};
		} catch (e) {
			point = { kind: 'error', message: errorText(e, 'No suggestion this time.') };
		}
	}

	const writeOwn = () =>
		(point = { kind: 'ok', point: { text: '', factId: null, sourceUrl: null, sourceName: null } });

	onMount(() => {
		if (!start) void suggest();
	});

	async function save(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		problem = '';
		try {
			const text = point.kind === 'ok' ? point.point.text.trim() : '';
			await post(`/api/startups/${startup.id}`, {
				action: 'set_pitch',
				role,
				usefulPoint: point.kind === 'ok' && text ? { text, factId: point.point.factId } : null
			});
			await invalidateAll();
			ondone();
		} catch (err) {
			problem = errorText(err, 'Not saved.');
		} finally {
			saving = false;
		}
	}
</script>

<form onsubmit={save}>
	<fieldset>
		<legend class="sr-only">The role you are asking for</legend>
		<div class="flex flex-wrap gap-2">
			{#each roles as r, i (r)}
				<label class="role-pill">
					<input
						type="radio"
						name="role"
						value={r}
						checked={picked === r || (picked === '' && i === 0)}
						onchange={() => (picked = r)}
						class="sr-only"
					/>
					{r}
				</label>
			{/each}
			<label class="role-pill">
				<input
					type="radio"
					name="role"
					value={OWN}
					checked={picked === OWN}
					onchange={() => (picked = OWN)}
					class="sr-only"
				/>
				Type my own
			</label>
		</div>
		{#if picked === OWN}
			<label class="mt-3 grid max-w-[24rem] gap-1">
				<span class="text-sm text-muted">Your role</span>
				<input
					class="field"
					bind:value={own}
					maxlength="60"
					required
					autocomplete="off"
					placeholder="Machine Learning Intern"
				/>
			</label>
		{/if}
	</fieldset>

	<section
		class="mt-6 border-t pt-4"
		aria-labelledby="useful-title"
		aria-busy={point.kind === 'loading'}
	>
		<h3 id="useful-title" class="font-medium">One thing you could help with</h3>
		<p class="text-sm text-muted">It goes first under “How I can be useful” in your email.</p>
		{#if point.kind === 'loading'}
			<p class="mt-3" role="status">Writing one from what they build and your skills…</p>
		{:else if point.kind === 'ok'}
			<label class="mt-3 grid gap-1">
				<span class="sr-only">One thing you could help with</span>
				<textarea
					class="field py-2 leading-normal"
					rows="3"
					maxlength="300"
					bind:value={point.point.text}></textarea>
			</label>
			<div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
				{#if point.point.sourceUrl}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- the fact's source page -->
					<a
						class="underline"
						href={point.point.sourceUrl}
						target="_blank"
						rel="noopener noreferrer"
					>
						From {point.point.sourceName}<span class="sr-only"> (opens in a new tab)</span>
					</a>
				{:else}
					<span class="text-muted">Your own words</span>
				{/if}
				<Button
					variant="quiet"
					size="sm"
					class="px-0 underline"
					onclick={() => suggest(point.kind === 'ok' ? point.point.text : undefined)}
				>
					Try another
				</Button>
				<Button
					variant="quiet"
					size="sm"
					class="px-0 underline"
					onclick={() => (point = { kind: 'off', was: point.kind === 'ok' ? point.point : null })}
				>
					Leave it out
				</Button>
			</div>
		{:else if point.kind === 'none'}
			<p class="mt-3">Nothing honest fits, so it is left out of your email. {point.reason}</p>
			<Button variant="quiet" size="sm" class="mt-2 px-0 text-sm underline" onclick={writeOwn}>
				Write one myself
			</Button>
		{:else if point.kind === 'error'}
			<p class="mt-3" role="alert">{point.message} It is left out unless you add one.</p>
			<div class="mt-2 flex flex-wrap gap-x-4 text-sm">
				<Button variant="quiet" size="sm" class="px-0 underline" onclick={() => suggest()}>
					Try again
				</Button>
				<Button variant="quiet" size="sm" class="px-0 underline" onclick={writeOwn}>
					Write one myself
				</Button>
			</div>
		{:else}
			<p class="mt-3">Left out of your email.</p>
			<Button
				variant="quiet"
				size="sm"
				class="mt-2 px-0 text-sm underline"
				onclick={() =>
					point.kind === 'off' && point.was
						? (point = { kind: 'ok', point: point.was })
						: suggest()}
			>
				Add it back
			</Button>
		{/if}
	</section>

	<Button type="submit" variant="primary" class="mt-6" disabled={saving || !role}>
		{saving ? 'Saving…' : 'Use this role'}
	</Button>
	{#if problem}<p class="mt-3 text-sm" role="alert">{problem}</p>{/if}
</form>

<style>
	.role-pill {
		display: inline-flex;
		align-items: center;
		min-height: 2.5rem;
		padding-inline: 1rem;
		border: 1px solid var(--color-line-strong);
		border-radius: var(--radius-pill);
		background: var(--color-paper);
		cursor: pointer;
		transition: background-color 150ms var(--ease-quick);
	}
	.role-pill:hover {
		background: var(--color-newsprint);
	}
	/* Selected is sand, with an ink edge so it does not rely on colour alone. */
	.role-pill:has(input:checked) {
		border-color: var(--color-ink);
		background: var(--color-sand);
		font-weight: 500;
	}
	.role-pill:has(input:focus-visible) {
		outline: 2px solid var(--color-ink);
		outline-offset: 2px;
	}
</style>
