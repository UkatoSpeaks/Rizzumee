<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import EmptyShapes from '#lib/components/EmptyShapes.svelte';
	import { daysAgo, formatDate } from '#lib/format.js';
	import type { Card, TrackStatus } from '#lib/types/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const COLUMNS: { id: TrackStatus; label: string }[] = [
		{ id: 'sent', label: 'Sent' },
		{ id: 'replied', label: 'Replied' },
		{ id: 'interview', label: 'Interview' },
		{ id: 'closed', label: 'Closed' },
		{ id: 'bounced', label: 'Bounced' }
	];

	let busy = $state<string | null>(null);
	let problem = $state('');
	let announcement = $state('');

	async function post(card: Card, body: Record<string, unknown>) {
		const res = await fetch(`/api/drafts/${card.id}`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		const out = (await res.json().catch(() => null)) as { message?: string } | null;
		if (!res.ok) throw new Error(out?.message ?? `The app answered ${res.status}.`);
	}

	async function move(card: Card, to: TrackStatus) {
		if (busy || to === card.status) return;
		busy = card.id;
		problem = '';
		try {
			await post(card, { action: 'move', to });
			announcement = `Moved ${card.name} at ${card.company} to ${COLUMNS.find((c) => c.id === to)?.label}.`;
		} catch (e) {
			problem = e instanceof Error ? e.message : 'Not moved.';
			announcement = problem;
		} finally {
			busy = null;
			await invalidateAll();
		}
	}

	async function followUp(card: Card) {
		if (busy) return;
		busy = card.id;
		problem = '';
		try {
			await post(card, { action: 'follow_up' });
			await goto(resolve('/review'));
		} catch (e) {
			problem = e instanceof Error ? e.message : 'The follow-up was not written.';
			announcement = problem;
		} finally {
			busy = null;
		}
	}
</script>

<svelte:head><title>Track replies | Rizzume</title></svelte:head>

<div class="flex flex-1 flex-col">
	<div class="mx-auto w-full max-w-app flex-1 px-4 pt-6 pb-24 lg:px-8 lg:pt-10 lg:pb-16">
		<h1 class="section-head">Any replies yet?</h1>
		<p class="mt-2 text-muted">
			Move each card when something happens. Rizzume never reads your mailbox.
		</p>
		{#if problem}
			<p class="mt-4 text-sm" role="alert">
				<span class="font-medium">Not done.</span>
				{problem}
			</p>
		{/if}
		{#if data.loadError}
			<div class="mt-10 max-w-[40rem]" role="alert">
				<h2 class="heading-panel">Track replies did not load</h2>
				<p class="mt-3 max-w-[52ch] text-lg">
					The database did not answer. Start it with docker compose up -d, then try again.
				</p>
				<Button href={resolve('/pipeline')} variant="outline" class="mt-6">Try again</Button>
			</div>
		{:else if data.cards.length === 0}
			<div class="mt-10 max-w-[40rem]">
				<EmptyShapes class="h-12 w-auto" />
				<h2 class="heading-panel mt-8">Nothing sent yet</h2>
				<p class="mt-3 max-w-[52ch] text-lg">
					After you send an email from Gmail and press "Yes, sent", it shows up here.
				</p>
				<Button href={resolve('/review')} variant="primary" class="mt-6">Check emails</Button>
			</div>
		{:else}
			<div class="mt-8 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:mt-10 lg:grid-cols-5">
				{#each COLUMNS as col (col.id)}
					{const cards = $derived(data.cards.filter((c) => c.status === col.id))}
					<section class="min-w-0" aria-labelledby="col-{col.id}">
						<h2
							id="col-{col.id}"
							class="flex items-baseline justify-between border-b border-ink pb-2 font-medium"
						>
							{col.label} <span class="tnum text-sm text-muted">{cards.length}</span>
						</h2>
						<ul>
							{#each cards as card (card.id)}
								<li class="grid gap-2 border-b py-3">
									<div>
										<a
											class="font-medium break-words underline-offset-4 hover:underline"
											href={resolve('/startups/[id]', { id: card.startupId })}
										>
											{card.company}
										</a>
										<p class="text-sm">
											{card.name}{#if card.role}, {card.role}{/if}
										</p>
										<p class="text-sm text-muted">
											{card.channel === 'linkedin'
												? 'LinkedIn'
												: 'Email'}{#if card.type === 'follow_up'}, follow-up{/if}{#if card.sentAt},
												sent {formatDate(card.sentAt)}
												({daysAgo(card.sentAt, new Date())}){/if}
										</p>
									</div>
									{#if card.followUpDue}
										<div class="grid gap-2 rounded-panel bg-sand p-3 text-sm">
											<p class="font-medium">Any reply?</p>
											<div class="flex flex-wrap gap-2">
												<Button
													size="sm"
													variant="outline"
													disabled={busy !== null}
													onclick={() => move(card, 'replied')}
												>
													Yes, replied
												</Button>
												<Button
													size="sm"
													variant="primary"
													disabled={busy !== null}
													onclick={() => followUp(card)}
												>
													No, write a follow-up
												</Button>
											</div>
										</div>
									{/if}
									<label class="flex items-center gap-2 text-sm">
										<span class="text-muted">Move to</span>
										<select
											class="h-8 rounded-panel border border-line-strong bg-sheet px-2"
											value={card.status}
											disabled={busy !== null}
											onchange={(e) => move(card, e.currentTarget.value as TrackStatus)}
										>
											{#each COLUMNS as c (c.id)}<option value={c.id}>{c.label}</option>{/each}
										</select>
									</label>
								</li>
							{:else}
								<li class="py-3 text-sm text-muted">None yet</li>
							{/each}
						</ul>
					</section>
				{/each}
			</div>
		{/if}
	</div>
	<p class="sr-only" role="status" aria-live="polite">{announcement}</p>
</div>
