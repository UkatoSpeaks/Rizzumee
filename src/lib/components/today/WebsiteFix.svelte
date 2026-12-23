<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import { errorText, post } from '#lib/post.js';
	import { websiteSearch } from '#lib/steps.js';
	import type { Startup } from '#lib/types/index.js';

	// Step 1 on the startup page. Saving a website also reads it, which takes about half a minute.
	let { startup, ondone }: { startup: Startup; ondone?: () => void } = $props();

	let busy = $state<'yes' | 'no' | 'save' | null>(null);
	let error = $state('');
	let website = $state('');

	const googleUrl = $derived(websiteSearch(startup.name, startup.description));
	const pasted = $derived(website.trim().length > 0);

	async function send(kind: 'yes' | 'no' | 'save', body: Record<string, unknown>) {
		busy = kind;
		error = '';
		try {
			await post(`/api/startups/${startup.id}`, body);
			website = '';
			ondone?.();
		} catch (e) {
			error = errorText(e, 'Could not save. Check that the app is running.');
		} finally {
			busy = null;
			// The page moves on to step 2 by itself once the website is set.
			await invalidateAll();
		}
	}

	function save(e: SubmitEvent) {
		e.preventDefault();
		void send('save', { action: 'set_website', website });
	}
</script>

{#if busy === 'yes' || busy === 'save'}
	<p class="text-lg" role="status">Reading their site, about 30 seconds.</p>
	<p class="mt-1 text-muted">You move on to the next step by yourself when it is done.</p>
{:else if startup.websiteGuess && !startup.domain}
	<p class="text-lg">Is this them?</p>
	<p class="mt-2 min-w-0 break-words">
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
	<div class="mt-4 flex flex-wrap gap-2">
		<Button
			variant="primary"
			disabled={busy !== null}
			onclick={() =>
				send('yes', { action: 'set_website', website: startup.websiteGuess?.domain ?? '' })}
		>
			Yes, use it
		</Button>
		<Button
			variant="outline"
			disabled={busy !== null}
			onclick={() => send('no', { action: 'reject_website' })}
		>
			{busy === 'no' ? 'Saving…' : 'No'}
		</Button>
	</div>
{:else}
	<p class="text-lg">
		{#if startup.domain}
			Now {startup.domain}. Paste another link to change it.
		{:else if startup.websiteChecked}
			We couldn’t find it. Search, then paste it here.
		{:else}
			Still looking for it. You can search and paste it yourself.
		{/if}
	</p>
	<form class="mt-4 grid max-w-[36rem] gap-3" onsubmit={save}>
		<label class="grid gap-1">
			<span class="text-sm text-muted">Their website</span>
			<input
				class="field"
				type="text"
				inputmode="url"
				autocomplete="off"
				placeholder="Paste the link, like jewelbox.co.in"
				required
				bind:value={website}
			/>
		</label>
		<div class="flex flex-wrap items-center gap-2">
			<!-- eslint-disable svelte/no-navigation-without-resolve -- external Google search -->
			<Button
				href={googleUrl}
				target="_blank"
				rel="noopener noreferrer"
				variant={pasted ? 'outline' : 'primary'}
			>
				Search Google<span class="sr-only"> (opens in a new tab)</span>
			</Button>
			{#if pasted}
				<Button type="submit" variant="primary" disabled={busy !== null}>Use this website</Button>
			{/if}
		</div>
	</form>
{/if}
{#if error}<p class="mt-3 text-sm" role="alert">{error}</p>{/if}
