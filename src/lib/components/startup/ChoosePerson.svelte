<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import LinkedinLink from './LinkedinLink.svelte';
	import { errorText, post } from '#lib/post.js';
	import { bestPerson } from '#lib/steps.js';
	import { firstName } from '#lib/template.js';
	import type { Person, Startup } from '#lib/types/index.js';

	// Step 2: contact cards as on the landing page, founders first, the best one marked.
	let { startup, people, ondone }: { startup: Startup; people: Person[]; ondone: () => void } =
		$props();

	const SHOWN = 3;
	let showAll = $state(false);
	let adding = $state(false);
	let busy = $state<number | 'add' | null>(null);
	let problem = $state('');

	const best = $derived(bestPerson(people));
	// The server sends founders first; the best person leads.
	const ordered = $derived(
		best ? [...people].sort((a, b) => Number(b.id === best.id) - Number(a.id === best.id)) : people
	);
	const shown = $derived(showAll ? ordered : ordered.slice(0, SHOWN));

	async function choose(p: Person) {
		busy = p.id;
		problem = '';
		try {
			await post(`/api/startups/${startup.id}`, { action: 'choose_person', contactId: p.id });
			await invalidateAll();
			ondone();
		} catch (e) {
			problem = errorText(e, 'Not saved.');
		} finally {
			busy = null;
		}
	}

	async function add(e: SubmitEvent & { currentTarget: HTMLFormElement }) {
		e.preventDefault();
		const form = e.currentTarget;
		const f = new FormData(form);
		const text = (k: string) => {
			const v = f.get(k);
			return typeof v === 'string' ? v : '';
		};
		busy = 'add';
		problem = '';
		try {
			await post(`/api/startups/${startup.id}`, {
				action: 'add_person',
				name: text('name'),
				role: text('role'),
				linkedinUrl: text('linkedinUrl')
			});
			form.reset();
			adding = false;
			showAll = true;
			await invalidateAll();
		} catch (err) {
			problem = errorText(err, 'Not added.');
		} finally {
			busy = null;
		}
	}
</script>

{#if people.length === 0}
	<p class="text-lg">No one is named on their site or in the article yet.</p>
{:else}
	<ul class="cards">
		{#each shown as p (p.id)}
			{const isBest = $derived(best?.id === p.id)}
			<li class="card" data-chosen={startup.chosenContactId === p.id ? '' : undefined}>
				<p class="name text-lg leading-tight font-medium" lang="en">{p.name}</p>
				<p class="mt-1 break-words text-muted">
					{p.role || 'Role not listed'}{#if p.isFounder && !/founder/i.test(p.role)}, founder{/if}
				</p>
				{#if isBest}
					<p class="mt-3">
						<span class="best-tag">Best person to write to</span>
					</p>
					<p class="mt-1 text-sm">{best?.why}</p>
				{/if}
				<div class="mt-4 mb-4 border-t pt-3">
					<LinkedinLink
						href={p.linkedinUrl}
						search={p.linkedinSearch}
						label="LinkedIn"
						who={p.name}
						endpoint="/api/contacts/{p.id}"
						example="https://www.linkedin.com/in/name"
					/>
				</div>
				<Button
					class="mt-auto w-full"
					variant={isBest ? 'primary' : 'outline'}
					disabled={busy !== null}
					onclick={() => choose(p)}
				>
					<span class="truncate">
						{busy === p.id ? 'Saving…' : `Write to ${firstName(p.name)}`}
					</span>
				</Button>
			</li>
		{/each}
	</ul>
	{#if people.length > SHOWN && !showAll}
		<Button variant="quiet" class="mt-3 px-0" onclick={() => (showAll = true)}>
			{`Show everyone (${people.length})`}
		</Button>
	{/if}
{/if}

{#if adding}
	<form class="mt-4 grid max-w-[30rem] gap-3" onsubmit={add}>
		<p class="font-medium">Add someone else</p>
		<label class="grid gap-1">
			<span class="text-sm text-muted">Full name</span>
			<input name="name" class="field" required autocomplete="off" />
		</label>
		<label class="grid gap-1">
			<span class="text-sm text-muted">Role</span>
			<input name="role" class="field" placeholder="Co-founder and CTO" autocomplete="off" />
		</label>
		<label class="grid gap-1">
			<span class="text-sm text-muted">LinkedIn link (optional)</span>
			<input
				name="linkedinUrl"
				class="field"
				inputmode="url"
				placeholder="https://www.linkedin.com/in/name"
				autocomplete="off"
			/>
		</label>
		<div class="flex flex-wrap gap-2">
			<Button
				type="submit"
				variant={people.length === 0 ? 'primary' : 'outline'}
				disabled={busy !== null}
			>
				{busy === 'add' ? 'Adding…' : 'Add person'}
			</Button>
			<Button variant="quiet" onclick={() => (adding = false)}>Cancel</Button>
		</div>
	</form>
{:else}
	<p class="mt-3">
		<Button variant="quiet" size="sm" class="px-0 underline" onclick={() => (adding = true)}>
			Add someone else
		</Button>
	</p>
{/if}
{#if problem}<p class="mt-3 text-sm" role="alert">{problem}</p>{/if}

<style>
	.cards {
		display: grid;
		gap: 1rem;
	}
	/* The landing page's contact card: paper, an ink rule, no shadow (it is not a clipping). */
	.card {
		display: flex;
		flex-direction: column;
		min-width: 0;
		padding: 1rem;
		border: 1px solid var(--color-ink);
		border-radius: var(--radius-panel);
		background: var(--color-paper);
	}
	/* Long names break at syllables, not mid-letter. */
	.name {
		overflow-wrap: break-word;
		hyphens: auto;
	}
	.card[data-chosen] {
		background: var(--color-sand);
	}
	.best-tag {
		display: inline-flex;
		align-items: center;
		min-height: 1.5rem;
		padding-inline: 0.625rem;
		border-radius: var(--radius-pill);
		background: var(--color-sand);
		font-size: var(--text-sm);
	}
	.card[data-chosen] .best-tag {
		background: var(--color-paper);
	}
	@media (min-width: 40rem) {
		.cards {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 90rem) {
		.cards {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
</style>
