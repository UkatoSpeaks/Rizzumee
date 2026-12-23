<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import { errorText, post } from '#lib/post.js';

	/**
	 * A LinkedIn button: the real link when their site or the article had one, else LinkedIn's
	 * own search plus "Paste link" to save the right page. Rizzume never opens or reads LinkedIn.
	 */
	let {
		href,
		search,
		label,
		who,
		endpoint,
		example,
		icon = false
	}: {
		href: string | null;
		search: string;
		/** "Company LinkedIn" or "LinkedIn". */
		label: string;
		/** Whose page it is, for screen readers. */
		who: string;
		endpoint: string;
		example: string;
		/** Shows the LinkedIn mark before the words (Check emails' Contact section). */
		icon?: boolean;
	} = $props();

	let pasting = $state(false);
	let url = $state('');
	let saving = $state(false);
	let problem = $state('');
	const id = $props.id();

	async function save(e: SubmitEvent) {
		e.preventDefault();
		saving = true;
		problem = '';
		try {
			await post(endpoint, { action: 'set_linkedin', url });
			pasting = false;
			url = '';
			await invalidateAll();
		} catch (err) {
			problem = errorText(err, 'Not saved.');
		} finally {
			saving = false;
		}
	}
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- LinkedIn pages and searches are external -->
<div class="flex flex-wrap items-center gap-x-3 gap-y-2">
	{#snippet mark()}
		{#if icon}
			<svg viewBox="0 0 16 16" class="size-4 flex-none" aria-hidden="true" fill="currentColor">
				<path
					d="M2 1.5h12a.5.5 0 0 1 .5.5v12a.5.5 0 0 1-.5.5H2a.5.5 0 0 1-.5-.5V2a.5.5 0 0 1 .5-.5Zm1.6 4.7V12h1.8V6.2H3.6Zm.9-2.8a1 1 0 1 0 0 2 1 1 0 0 0 0-2Zm2.3 2.8V12h1.8V9c0-.8.2-1.5 1.1-1.5s1 .8 1 1.5v3h1.8V8.7c0-1.6-.4-2.7-2.2-2.7-.9 0-1.5.5-1.7.9V6.2H6.8Z"
				/>
			</svg>
		{/if}
	{/snippet}
	{#if href}
		<Button variant="outline" size="sm" {href} target="_blank" rel="noopener noreferrer">
			{@render mark()}{label}<span class="sr-only"> of {who} (opens in a new tab)</span>
		</Button>
	{:else}
		<Button variant="outline" size="sm" href={search} target="_blank" rel="noopener noreferrer">
			{@render mark()}Find on LinkedIn<span class="sr-only">
				for {who} (opens a LinkedIn search in a new tab)
			</span>
		</Button>
		{#if !pasting}
			<Button variant="quiet" size="sm" class="px-1" onclick={() => (pasting = true)}>
				Paste link<span class="sr-only"> to {who}'s LinkedIn</span>
			</Button>
		{/if}
	{/if}
</div>
{#if pasting}
	<form class="mt-2 flex flex-wrap items-center gap-2" onsubmit={save}>
		<label class="sr-only" for="li-{id}">LinkedIn link for {who}</label>
		<input
			id="li-{id}"
			class="field min-w-0 flex-1 basis-48"
			type="text"
			inputmode="url"
			autocomplete="off"
			placeholder={example}
			required
			bind:value={url}
		/>
		<Button type="submit" variant="outline" size="sm" disabled={saving}>
			{saving ? 'Saving…' : 'Save link'}
		</Button>
		<Button variant="quiet" size="sm" class="px-1" onclick={() => (pasting = false)}>Cancel</Button>
	</form>
{/if}
{#if problem}<p class="mt-1 text-sm" role="alert">{problem}</p>{/if}
