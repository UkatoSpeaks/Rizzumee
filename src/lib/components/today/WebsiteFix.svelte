<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import type { Startup } from '#lib/types/index.js';

	let { startup }: { startup: Startup } = $props();

	let busy = $state<'yes' | 'no' | 'save' | null>(null);
	let error = $state('');
	let website = $state('');

	const googleUrl = $derived(
		`https://www.google.com/search?q=${encodeURIComponent(`${startup.name} startup`)}`
	);

	/** Saving a website also researches it, which can take half a minute. */
	async function send(kind: 'yes' | 'no' | 'save', body: Record<string, unknown>) {
		busy = kind;
		error = '';
		try {
			const res = await fetch(`/api/startups/${startup.id}`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(body)
			});
			const out = (await res.json().catch(() => null)) as { message?: string } | null;
			if (!res.ok) error = out?.message ?? 'Could not save. Check that the app is running.';
			else website = '';
		} catch {
			error = 'Could not save. Check that the app is running.';
		} finally {
			busy = null;
			await invalidateAll();
		}
	}

	function save(e: SubmitEvent) {
		e.preventDefault();
		void send('save', { action: 'set_website', website });
	}
</script>

<section class="border-b px-4 py-4 lg:px-8" aria-label="Website">
	{#if startup.websiteGuess}
		<h3 class="font-medium">Is this them?</h3>
		<p class="mt-1 min-w-0 break-words">
			<!-- eslint-disable svelte/no-navigation-without-resolve -- external site the user checks -->
			<a
				href={startup.websiteGuess.url}
				target="_blank"
				rel="noopener noreferrer"
				class="font-medium underline underline-offset-4"
			>
				{startup.websiteGuess.title}<span class="sr-only"> (opens in a new tab)</span>
			</a>
			<span class="text-muted">{startup.websiteGuess.domain}</span>
		</p>
		<p class="mt-1 text-sm text-muted">
			The page names {startup.name}, but no founder or product from the article.
		</p>
		<div class="mt-3 flex flex-wrap gap-2">
			<Button
				variant="primary"
				size="sm"
				disabled={busy !== null}
				onclick={() =>
					send('yes', { action: 'set_website', website: startup.websiteGuess?.domain ?? '' })}
			>
				{busy === 'yes' ? 'Saving and researching…' : 'Yes'}
			</Button>
			<Button
				variant="outline"
				size="sm"
				disabled={busy !== null}
				onclick={() => send('no', { action: 'reject_website' })}
			>
				{busy === 'no' ? 'Saving…' : 'No'}
			</Button>
		</div>
	{:else}
		<h3 class="font-medium">Needs website</h3>
		<p class="mt-1 text-sm text-muted">
			{startup.websiteChecked
				? 'No site matched the article. Search for it and paste the address.'
				: 'Looking for it in the other articles and likely addresses. You can also paste it.'}
		</p>
		<form class="mt-3 flex flex-wrap items-center gap-2" onsubmit={save}>
			<label class="sr-only" for="website-{startup.id}">Website of {startup.name}</label>
			<input
				id="website-{startup.id}"
				class="field min-w-0 flex-1 basis-56"
				type="text"
				inputmode="url"
				autocomplete="off"
				placeholder="Paste the website"
				required
				bind:value={website}
			/>
			<Button type="submit" variant="primary" size="sm" disabled={busy !== null}>
				{busy === 'save' ? 'Saving and researching…' : 'Save'}
			</Button>
			<!-- eslint-disable svelte/no-navigation-without-resolve -- external Google search -->
			<a
				href={googleUrl}
				target="_blank"
				rel="noopener noreferrer"
				class="text-sm font-medium underline underline-offset-4"
			>
				Search Google<span class="sr-only"> (opens in a new tab)</span>
			</a>
		</form>
	{/if}
	{#if error}<p class="mt-2 text-sm" role="alert">{error}</p>{/if}
</section>
