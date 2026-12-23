<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import { errorText, post } from '#lib/post.js';
	import { firstName } from '#lib/template.js';
	import type { Person } from '#lib/types/index.js';

	// Step 4: Reveal email for the chosen person, then open the draft on Check emails.
	let {
		person,
		lowCredits
	}: {
		person: Person;
		/** One quiet line, only when a finder is nearly out of free credits. */ lowCredits:
			string | null;
	} = $props();

	let busy = $state<'reveal' | 'draft' | 'email' | null>(null);
	let note = $state('');
	let confirm = $state<string | null>(null);
	let typing = $state(false);
	let email = $state('');
	const first = $derived(firstName(person.name));

	async function reveal(confirmed = false) {
		busy = 'reveal';
		note = '';
		confirm = null;
		try {
			const out = await post(`/api/contacts/${person.id}`, {
				action: 'reveal',
				confirm: confirmed
			});
			if (out.status === 'confirm' && typeof out.message === 'string') confirm = out.message;
			else if (out.status === 'busy') note = 'A search for this person is already running.';
			else if (out.status === 'retry')
				note = typeof out.problem === 'string' ? out.problem : 'Try again later.';
		} catch (e) {
			note = errorText(e, 'The search failed.');
		} finally {
			busy = null;
			await invalidateAll();
		}
	}

	/** Writes the draft if there is none yet, then opens Check emails. */
	async function read(channel: 'email' | 'linkedin') {
		if (person.draft) return goto(resolve('/review'));
		busy = 'draft';
		note = '';
		try {
			const out = await post(`/api/contacts/${person.id}`, { action: 'draft', channel });
			if (out.status === 'needs_fact') {
				note =
					'Nothing saved about them is good enough to open with. Add a fact on Pick startups, under Your startups.';
				return;
			}
			await goto(resolve('/review'));
		} catch (e) {
			note = errorText(e, 'The draft was not written.');
		} finally {
			busy = null;
		}
	}

	async function saveEmail(e: SubmitEvent) {
		e.preventDefault();
		busy = 'email';
		note = '';
		try {
			await post(`/api/contacts/${person.id}`, { action: 'set_email', email });
			typing = false;
			await invalidateAll();
		} catch (err) {
			note = errorText(err, 'Not saved.');
		} finally {
			busy = null;
		}
	}

	const STAMP = {
		verified: 'Verified',
		unverified: 'Not verified',
		catch_all: 'Catch-all'
	} as const;
</script>

{#if person.revealStatus === 'found' && person.email}
	<div class="found">
		<p class="text-sm text-muted">{person.name}’s email</p>
		<p class="mt-1 text-xl font-medium break-all">{person.email}</p>
		<p class="mt-1 text-sm text-muted">From {person.emailSource ?? 'their website'}</p>
		<p class="stamp-mark email-stamp" data-v={person.verification}>
			<span class="sr-only">Email: </span>{STAMP[person.verification]}
		</p>
	</div>
	<Button variant="primary" class="mt-6" disabled={busy !== null} onclick={() => read('email')}>
		{busy === 'draft' ? 'Writing your email…' : 'Read your email'}
	</Button>
	{#if person.draft && person.draft.status !== 'draft'}
		<p class="mt-2 text-sm text-muted">Already {person.draft.status}.</p>
	{/if}
{:else if person.revealStatus === 'searching' || busy === 'reveal'}
	<p class="text-lg" role="status">Looking for {first}’s email…</p>
	<p class="mt-1 text-muted">This can take up to a minute. Nothing is charged twice.</p>
{:else if person.revealStatus === 'not_found'}
	<p class="text-lg">No email found for {first}. Nothing more will be spent on them.</p>
	<div class="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
		<Button variant="primary" disabled={busy !== null} onclick={() => read('linkedin')}>
			{busy === 'draft' ? 'Writing…' : 'Write a LinkedIn message'}
		</Button>
		{#if !typing}
			<Button variant="quiet" size="sm" class="px-0 underline" onclick={() => (typing = true)}>
				Add email myself
			</Button>
		{/if}
	</div>
	{#if typing}
		<form class="mt-4 flex max-w-[30rem] flex-wrap items-end gap-2" onsubmit={saveEmail}>
			<label class="grid min-w-0 flex-1 basis-56 gap-1">
				<span class="text-sm text-muted">Email for {person.name}</span>
				<input
					class="field"
					type="email"
					required
					placeholder="name@company.com"
					bind:value={email}
				/>
			</label>
			<Button type="submit" variant="outline" disabled={busy !== null}>
				{busy === 'email' ? 'Saving…' : 'Save email'}
			</Button>
		</form>
		<p class="mt-2 text-sm text-muted">An email you add is always shown as not verified.</p>
	{/if}
{:else if confirm}
	<p role="alert">{confirm}</p>
	<div class="mt-4 flex flex-wrap gap-2">
		<Button variant="primary" onclick={() => reveal(true)}>Reveal anyway</Button>
		<Button variant="quiet" onclick={() => (confirm = null)}>Cancel</Button>
	</div>
{:else}
	<p class="text-lg">Search for {first}’s work email.</p>
	<p class="mt-1 text-muted">
		Their website first, then the free email finders. It runs once per person.
	</p>
	<Button variant="primary" class="mt-4" disabled={busy !== null} onclick={() => reveal()}>
		Reveal email
	</Button>
{/if}

{#if note || person.revealError}
	<p class="mt-3 text-sm" role="alert">{note || person.revealError}</p>
{/if}
{#if lowCredits}<p class="mt-3 text-sm text-muted">{lowCredits}</p>{/if}

<style>
	.found {
		position: relative;
		max-width: 34rem;
		padding: 1rem 1rem 1.25rem;
		border: 1px solid var(--color-ink);
		border-radius: var(--radius-panel);
		background: var(--color-paper);
	}
	.email-stamp {
		position: absolute;
		top: -0.9rem;
		right: 0.75rem;
		rotate: 6deg;
		font-size: var(--text-sm);
	}
	/* Not verified and catch-all are never shown as green: gold rule, ink words. */
	.email-stamp[data-v='unverified'],
	.email-stamp[data-v='catch_all'] {
		border-color: var(--color-gold);
		color: var(--color-ink);
	}
</style>
