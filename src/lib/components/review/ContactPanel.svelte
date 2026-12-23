<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import LinkedinLink from '#lib/components/startup/LinkedinLink.svelte';
	import WebsiteFix from '#lib/components/today/WebsiteFix.svelte';
	import { errorText, post } from '#lib/post.js';
	import { contactStep } from '#lib/review.js';
	import { linkedinCompanySearch } from '#lib/steps.js';
	import { firstName } from '#lib/template.js';
	import type { Draft, Person } from '#lib/types/index.js';

	// Check emails, right column: get this person's email, their links, or switch person.
	let {
		draft,
		hasTo,
		onrevealed,
		onswitched,
		onlinkedin,
		ontype,
		oncopy
	}: {
		draft: Draft;
		/** To holds something, so Open in Gmail takes the orange and Get email steps back. */
		hasTo: boolean;
		/** An address arrived: the page fills To, or asks first if the user typed one. */
		onrevealed: (email: string) => void;
		/** The draft now goes to this person. */
		onswitched: (person: Person) => void;
		onlinkedin: () => void;
		ontype: () => void;
		oncopy: (email: string) => void;
	} = $props();

	const person = $derived(draft.people.find((p) => p.id === draft.contactId) ?? null);
	const name = $derived(person?.name ?? draft.contact.name);
	const role = $derived(person?.role ?? draft.contact.role);
	const first = $derived(firstName(name) || 'Their');
	const step = $derived(contactStep(draft, person));
	const others = $derived(draft.people.filter((p) => p.id !== draft.contactId));
	const emailed = $derived(others.filter((p) => p.draft && p.draft.status !== 'draft'));
	const canSwitch = $derived(draft.type === 'first' && others.length > 0);

	let busy = $state<'reveal' | 'switch' | 'linkedin' | null>(null);
	let note = $state('');
	let confirm = $state<string | null>(null);
	let switching = $state(false);

	async function reveal(confirmed = false) {
		if (!person || busy) return;
		const id = person.id;
		busy = 'reveal';
		note = '';
		confirm = null;
		try {
			const out = await post(`/api/contacts/${id}`, { action: 'reveal', confirm: confirmed });
			if (out.status === 'confirm' && typeof out.message === 'string') confirm = out.message;
			else if (out.status === 'busy') note = 'A search for this person is already running.';
			else if (out.status === 'retry')
				note = typeof out.problem === 'string' ? out.problem : 'Try again later.';
			await invalidateAll();
			// 'found' answers with the address; 'already' means an earlier search saved one.
			const email =
				typeof out.email === 'string'
					? out.email
					: draft.people.find((p) => p.id === id && p.revealStatus === 'found')?.email;
			if (email) onrevealed(email);
		} catch (e) {
			note = errorText(e, 'The search failed.');
			await invalidateAll();
		} finally {
			busy = null;
		}
	}

	async function switchTo(p: Person) {
		if (busy) return;
		busy = 'switch';
		note = '';
		try {
			await post(`/api/drafts/${draft.id}`, { action: 'switch_person', contactId: p.id });
			switching = false;
			confirm = null;
			await invalidateAll();
			onswitched(p);
		} catch (e) {
			note = errorText(e, 'Not switched.');
		} finally {
			busy = null;
		}
	}

	async function linkedin() {
		if (busy) return;
		busy = 'linkedin';
		note = '';
		try {
			await post(`/api/drafts/${draft.id}`, { action: 'use_linkedin' });
			await invalidateAll();
			onlinkedin();
		} catch (e) {
			note = errorText(e, 'Not changed.');
		} finally {
			busy = null;
		}
	}

	const STAMP = {
		verified: 'Verified',
		unverified: 'Not verified',
		catch_all: 'Catch-all'
	} as const;
	const website = $derived(draft.startup.domain ? `https://${draft.startup.domain}` : null);
</script>

<section class="px-5 py-5" aria-labelledby="contact-head">
	<h2 id="contact-head" class="font-medium">Contact {draft.company}</h2>
	<p class="mt-3 min-w-0 break-words">
		<span class="font-medium">{name || 'No one chosen yet'}</span>{#if role}<span
				class="text-muted"
			>
				, {role}
			</span>{/if}
	</p>

	<div class="mt-3" aria-live="polite">
		{#if draft.channel === 'linkedin'}
			<p class="text-sm text-muted">This draft is a LinkedIn message, so it needs no email.</p>
		{:else if step === 'website'}
			<p class="mb-3 text-sm">Add {draft.company}’s website first. Finders need it.</p>
			<WebsiteFix startup={draft.startup} />
		{:else if step === 'searching' || busy === 'reveal'}
			<p role="status">Looking for the email...</p>
			<p class="mt-1 text-sm text-muted">Up to a minute. Nothing is charged twice.</p>
		{:else if step === 'found' && person?.email}
			<div class="found">
				<p class="font-medium break-all">{person.email}</p>
				<p class="mt-1 text-sm text-muted">From {person.emailSource ?? 'their website'}</p>
				<p class="stamp-mark email-stamp" data-v={person.verification}>
					<span class="sr-only">Email: </span>{STAMP[person.verification]}
				</p>
			</div>
			<Button variant="outline" size="sm" class="mt-3" onclick={() => oncopy(person.email ?? '')}>
				Copy email<span class="sr-only"> address</span>
			</Button>
		{:else if step === 'not_found'}
			<p class="text-sm">No email found for {first}. Nothing more will be spent on them.</p>
			<div class="mt-3 flex flex-col items-start gap-2">
				{#if canSwitch}
					<Button variant="outline" size="sm" onclick={() => (switching = true)}>
						Try another person
					</Button>
				{/if}
				<Button variant="outline" size="sm" disabled={busy !== null} onclick={linkedin}>
					{busy === 'linkedin' ? 'Changing…' : 'Write a LinkedIn message'}
				</Button>
				<Button variant="quiet" size="sm" class="px-0 underline" onclick={ontype}>
					Type it myself
				</Button>
			</div>
		{:else if confirm}
			<p class="text-sm" role="alert">{confirm}</p>
			<div class="mt-3 flex flex-wrap gap-2">
				<Button variant="outline" size="sm" onclick={() => reveal(true)}>Get it anyway</Button>
				<Button variant="quiet" size="sm" onclick={() => (confirm = null)}>Cancel</Button>
			</div>
		{:else if person}
			<Button
				variant={hasTo ? 'outline' : 'primary'}
				class="w-full"
				disabled={busy !== null}
				onclick={() => reveal()}
			>
				{person.isFounder ? 'Get founder’s email' : 'Get email'}
			</Button>
			<p class="mt-2 text-sm text-muted">
				Their website first, then the free finders. Once per person.
			</p>
		{/if}
		{#if note || person?.revealError}
			<p class="mt-2 text-sm" role="alert">{note || person?.revealError}</p>
		{/if}
	</div>

	<ul class="links mt-5 border-t pt-4">
		{#if person}
			<li>
				{#if !person.linkedinUrl}<span class="text-sm text-muted">{first}’s LinkedIn</span>{/if}
				<LinkedinLink
					icon
					href={person.linkedinUrl}
					search={person.linkedinSearch}
					label="{first}’s LinkedIn"
					who={name}
					endpoint="/api/contacts/{person.id}"
					example="https://www.linkedin.com/in/name"
				/>
			</li>
		{/if}
		<li>
			{#if !draft.startup.linkedinUrl}<span class="text-sm text-muted">Company LinkedIn</span>{/if}
			<LinkedinLink
				icon
				href={draft.startup.linkedinUrl}
				search={linkedinCompanySearch(draft.company)}
				label="Company LinkedIn"
				who={draft.company}
				endpoint="/api/startups/{draft.startupId}"
				example="https://www.linkedin.com/company/acme"
			/>
		</li>
		{#if website}
			<li>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- the company's own site -->
				<Button
					variant="outline"
					size="sm"
					href={website}
					target="_blank"
					rel="noopener noreferrer"
				>
					<svg
						viewBox="0 0 16 16"
						class="size-4 flex-none"
						aria-hidden="true"
						fill="none"
						stroke="currentColor"
						stroke-width="1.3"
					>
						<circle cx="8" cy="8" r="6.3" />
						<path
							d="M1.7 8h12.6M8 1.7c1.8 1.8 2.6 3.9 2.6 6.3S9.8 12.5 8 14.3M8 1.7C6.2 3.5 5.4 5.6 5.4 8s.8 4.5 2.6 6.3"
						/>
					</svg>
					Website<span class="sr-only"> of {draft.company} (opens in a new tab)</span>
				</Button>
			</li>
		{/if}
	</ul>

	{#if canSwitch}
		<div class="mt-5 border-t pt-4">
			<Button
				variant="quiet"
				size="sm"
				class="px-0 underline"
				aria-expanded={switching}
				aria-controls="switch-list"
				onclick={() => (switching = !switching)}
			>
				Write to someone else at {draft.company}
			</Button>
			{#if switching}
				<div id="switch-list" class="mt-2">
					{#if emailed.length > 0}
						<p class="mb-2 text-sm" role="note">
							You already emailed {emailed.map((p) => p.name).join(', ')} at {draft.company}.
						</p>
					{/if}
					<ul class="grid gap-1">
						{#each others as p (p.id)}
							{const taken = $derived(p.draft !== null)}
							<li>
								<button
									type="button"
									class="person"
									disabled={taken || busy !== null}
									onclick={() => switchTo(p)}
								>
									<span class="min-w-0 break-words">
										<span class="font-medium">{p.name}</span>{#if p.role}<span class="text-muted">
												, {p.role}
											</span>{/if}
									</span>
									{#if p.draft}
										<span class="text-sm text-muted">
											{p.draft.status === 'draft' ? 'Has its own draft' : 'Emailed'}
										</span>
									{/if}
								</button>
							</li>
						{/each}
					</ul>
				</div>
			{/if}
		</div>
	{/if}
</section>

<style>
	.found {
		position: relative;
		/* Room above the address for the stamp, so it never covers the words. */
		padding: 1.5rem 0.875rem 0.875rem;
		border: 1px solid var(--color-ink);
		border-radius: var(--radius-panel);
		background: var(--color-paper);
	}
	.email-stamp {
		position: absolute;
		top: -0.85rem;
		right: 0.5rem;
		rotate: 6deg;
		font-size: var(--text-label);
	}
	/* Not verified and catch-all are never shown as green: gold rule, ink words. */
	.email-stamp[data-v='unverified'],
	.email-stamp[data-v='catch_all'] {
		border-color: var(--color-gold);
		color: var(--color-ink);
	}
	.links {
		display: grid;
		gap: 0.75rem;
	}
	.links li {
		display: grid;
		justify-items: start;
		gap: 0.25rem;
	}
	.person {
		display: flex;
		width: 100%;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.25rem 0.75rem;
		padding: 0.5rem 0.625rem;
		border-radius: var(--radius-panel);
		text-align: left;
	}
	.person:hover:not(:disabled) {
		background: var(--color-periwinkle);
	}
	.person:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}
</style>
