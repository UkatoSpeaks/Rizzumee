<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import EmptyShapes from '#lib/components/EmptyShapes.svelte';
	import DraftList from '#lib/components/review/DraftList.svelte';
	import DraftSource from '#lib/components/review/DraftSource.svelte';
	import OpeningField from '#lib/components/review/OpeningField.svelte';
	import { app, settings } from '#lib/state/app.svelte.js';
	import { startups } from '#lib/sample-data/index.js';
	import {
		approveBlock,
		needsTick,
		openingEdited,
		restoreOpening,
		rewriteOpening,
		TICK_REASON
	} from '#lib/review.js';
	import type { Draft } from '#lib/types/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const sendsLeft = $derived(data.preview === 'limit' ? 0 : app.sendsLeft);
	const waiting = $derived(data.preview === 'empty' ? [] : app.waitingDrafts);

	let pickedId = $state<string | null>(null);
	// While the APPROVED stamp shows, the approved draft stays on screen even though it has left the queue.
	let stamped = $state<Draft | null>(null);
	const selected = $derived(
		stamped ?? waiting.find((d) => d.id === pickedId) ?? waiting[0] ?? null
	);
	const index = $derived(selected ? waiting.findIndex((d) => d.id === selected.id) : -1);
	const startup = $derived(startups.find((s) => s.id === selected?.startupId));
	const w = $derived(selected ? app.working[selected.id] : null);

	const block = $derived(
		selected && w ? approveBlock(w, selected, sendsLeft, settings.dailyLimit) : null
	);
	const tickNeeded = $derived(selected && w ? needsTick(w, selected) : false);

	let activeFact = $state<number | null>(null);
	let openingRef = $state<HTMLTextAreaElement | null>(null);
	let confirmOpen = $state(false);

	type Notice =
		| { kind: 'confirm-rewrite' }
		| { kind: 'rewritten' }
		| { kind: 'rejected'; name: string }
		| { kind: 'logged'; name: string };
	let notice = $state<Notice | null>(null);
	let announcement = $state('');

	const companyOf = (d: Draft) => startups.find((s) => s.id === d.startupId)?.name ?? d.startupId;

	async function focusTitle() {
		await tick();
		document.getElementById('draft-title')?.focus();
	}

	function pick(id: string) {
		if (stamped) return;
		pickedId = id;
		activeFact = null;
		if (notice?.kind === 'confirm-rewrite' || notice?.kind === 'rewritten') notice = null;
	}

	function step(dir: 1 | -1) {
		const next = waiting[index + dir];
		if (next) pick(next.id);
	}

	function findFact(i: number) {
		const quote = selected?.facts[i]?.quote;
		if (!quote || !w || !openingRef) return;
		const at = w.opening.toLowerCase().indexOf(quote.toLowerCase());
		if (at < 0) return;
		openingRef.focus();
		openingRef.setSelectionRange(at, at + quote.length);
	}

	function rewrite(force = false) {
		if (!selected || !w) return;
		if (!force && openingEdited(w)) {
			notice = { kind: 'confirm-rewrite' };
			announcement = 'You edited this opening. Rewrite it anyway?';
			return;
		}
		app.working[selected.id] = rewriteOpening(w, selected);
		notice = { kind: 'rewritten' };
		announcement = 'New opening written. The previous one can be restored.';
	}

	function restore() {
		if (!selected || !w) return;
		app.working[selected.id] = restoreOpening(w);
		notice = null;
		announcement = 'Previous opening restored.';
	}

	function reject() {
		if (!selected || stamped) return;
		const name = companyOf(selected);
		const next = waiting[index + 1] ?? waiting[index - 1] ?? null;
		app.reject(selected.id);
		pickedId = next?.id ?? null;
		notice = { kind: 'rejected', name };
		announcement = `Rejected the ${name} draft.${next ? ` Now showing ${companyOf(next)}.` : ''}`;
		void focusTitle();
	}

	function undoReject() {
		const id = app.undoReject();
		if (!id) return;
		pickedId = id;
		notice = null;
		const back = waiting.find((d) => d.id === id);
		announcement = `Undone. The ${back ? companyOf(back) : ''} draft is back.`;
		void focusTitle();
	}

	function confirmApprove() {
		if (!selected || block || stamped) return;
		const draft = selected;
		const next = waiting[index + 1] ?? waiting[index - 1] ?? null;
		confirmOpen = false;
		app.approve(draft.id);
		stamped = draft;
		const result = settings.dryRun ? 'Logged, not sent' : 'Sent';
		notice = { kind: 'logged', name: draft.contact.name };
		announcement = `Approved. ${result}: the email to ${draft.contact.name}.`;
		// Long enough to see the stamp land, short enough for a daily routine.
		setTimeout(() => {
			stamped = null;
			pickedId = next?.id ?? null;
			void focusTitle();
		}, 900);
	}
</script>

<svelte:head><title>Review | Rizzume</title></svelte:head>

<div class="flex flex-1 flex-col max-md:pb-52">
	<!-- Header: one slim row, like Today -->
	<section class="border-b" aria-labelledby="review-heading">
		<div
			class="mx-auto flex min-h-12 w-full max-w-app flex-wrap items-center gap-x-6 gap-y-1 border-x px-4 py-2.5 lg:px-8"
		>
			{#if data.preview === 'loading'}
				<div class="h-5 w-40 rounded-panel bg-sand" aria-hidden="true"></div>
				<h1 id="review-heading" class="sr-only">Loading drafts</h1>
			{:else}
				<h1 id="review-heading" class="min-w-0 text-md font-medium break-words">
					{#if data.preview === 'error'}
						Review
					{:else if waiting.length > 0}
						<span class="tnum">{waiting.length}</span>
						{waiting.length === 1 ? 'draft' : 'drafts'} to review
					{:else}
						No drafts waiting
					{/if}
				</h1>
				{#if settings.dryRun && data.preview !== 'error'}
					<p class="text-sm text-muted">Dry run: approved emails are logged, not sent</p>
				{/if}
			{/if}
		</div>
	</section>

	<div class="flex flex-1 flex-col">
		<div class="relative mx-auto grid w-full max-w-app flex-1 border-x lg:grid-cols-12">
			{#if data.preview === 'loading'}
				<div class="border-b lg:col-span-3 lg:border-r lg:border-b-0" aria-hidden="true">
					{#each [0, 1, 2] as i (i)}
						<div class="border-b px-4 py-5 lg:px-6">
							<div class="h-5 w-2/3 rounded-panel bg-sand"></div>
						</div>
					{/each}
				</div>
				<div class="space-y-6 px-4 py-8 lg:col-span-6 lg:border-r lg:px-8" aria-busy="true">
					<p class="sr-only" role="status">Loading drafts</p>
					<div class="h-6 w-1/2 rounded-panel bg-sand" aria-hidden="true"></div>
					<div class="h-24 rounded-panel bg-sand" aria-hidden="true"></div>
					<div class="h-40 rounded-panel bg-sand" aria-hidden="true"></div>
				</div>
				<div class="space-y-4 px-4 py-8 lg:col-span-3 lg:px-6" aria-hidden="true">
					<div class="h-5 w-1/2 rounded-panel bg-sand"></div>
					<div class="h-20 rounded-panel bg-sand"></div>
				</div>
			{:else if data.preview === 'error'}
				<div class="px-4 py-12 lg:col-span-8 lg:px-8" role="alert">
					<h2 class="heading-panel min-w-0 break-words">Drafts did not load</h2>
					<p class="mt-3 max-w-[52ch] text-lg">
						The database did not answer. Nothing was sent, and your edits from before are safe.
					</p>
					<Button href={resolve('/review')} variant="outline" class="mt-6">Try again</Button>
				</div>
			{:else if !selected || !w}
				<div class="px-4 py-12 lg:col-span-8 lg:px-8">
					<EmptyShapes class="h-12 w-auto" />
					<h2 class="heading-panel mt-8 min-w-0 break-words">Nothing to review</h2>
					<p class="mt-3 max-w-[52ch] text-lg">
						New drafts appear here after you keep a startup on Today and its research is done.
					</p>
					<div class="mt-6 flex flex-wrap items-center gap-4">
						<Button href={resolve('/today')} variant="primary">Go to Today</Button>
						{#if notice?.kind === 'rejected'}
							<p class="text-sm">
								Rejected the {notice.name} draft.
								<Button variant="quiet" size="sm" onclick={undoReject}>Undo</Button>
							</p>
						{/if}
					</div>
				</div>
			{:else}
				<aside class="border-b lg:col-span-3 lg:border-r lg:border-b-0" aria-label="Drafts waiting">
					<DraftList drafts={waiting} {startups} selectedId={selected.id} onselect={pick} />
					<!-- Phones: one draft at a time -->
					<div class="flex items-center justify-between gap-3 px-4 py-2 md:hidden">
						<Button
							variant="outline"
							size="sm"
							onclick={() => step(-1)}
							disabled={index <= 0 || !!stamped}
						>
							Previous
						</Button>
						<p class="text-sm font-medium">
							{#if index >= 0}
								Draft <span class="tnum">{index + 1}</span> of
								<span class="tnum">{waiting.length}</span>
							{:else}
								Approved
							{/if}
						</p>
						<Button
							variant="outline"
							size="sm"
							onclick={() => step(1)}
							disabled={index >= waiting.length - 1 || !!stamped}
						>
							Next
						</Button>
					</div>
				</aside>

				<section class="relative lg:col-span-6 lg:border-r" aria-labelledby="draft-title">
					<div class="px-4 pt-6 pb-8 lg:px-8" inert={!!stamped}>
						<h2
							id="draft-title"
							tabindex="-1"
							class="heading-panel min-w-0 break-words outline-none focus-visible:outline-2"
						>
							{companyOf(selected)}
						</h2>
						<p class="mt-1 text-muted">To {selected.contact.name}, {selected.contact.role}</p>

						<div class="mt-6 grid gap-5">
							<div>
								<label class="label" for="f-to">To</label>
								<input
									id="f-to"
									class="field"
									type="email"
									autocomplete="off"
									bind:value={app.working[selected.id].to}
								/>
							</div>
							<div>
								<label class="label" for="f-subject">Subject</label>
								<input
									id="f-subject"
									class="field"
									type="text"
									bind:value={app.working[selected.id].subject}
								/>
							</div>

							<div class="rounded-panel bg-sky px-4 pt-3 pb-4">
								<label class="label text-ink" for="f-opening">
									Opening, written from the facts
								</label>
								<p id="f-opening-hint" class="sr-only">Highlighted words come from a saved fact.</p>
								<div class="mt-2">
									<OpeningField
										id="f-opening"
										describedby="f-opening-hint"
										facts={selected.facts}
										{activeFact}
										bind:value={app.working[selected.id].opening}
										bind:ref={openingRef}
									/>
								</div>
							</div>

							<div>
								<label class="label" for="f-body">Body</label>
								<p id="f-body-hint" class="mt-1 text-sm text-muted">
									From your template. Edits here change only this email.
								</p>
								<textarea
									id="f-body"
									class="field body"
									rows="8"
									aria-describedby="f-body-hint"
									bind:value={app.working[selected.id].body}></textarea>
							</div>

							<label class="flex items-center gap-3 rounded-panel bg-sand px-4 py-3">
								<input
									type="checkbox"
									class="size-4 accent-ink"
									bind:checked={app.working[selected.id].attachResume}
								/>
								<span class="font-medium">{settings.resumeFileName}</span>
								<span class="ml-auto text-sm">{w.attachResume ? 'Attached' : 'Not attached'}</span>
							</label>
						</div>
					</div>

					{#if stamped}
						<p class="review-stamp stamp-mark" aria-hidden="true">Approved</p>
					{/if}

					<!-- Fixed on phones (the page pads for it); sticky from 768px so Approve is always in reach. -->
					<div
						class="z-30 border-t bg-paper max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:pb-[env(safe-area-inset-bottom)] md:sticky md:bottom-0"
					>
						<div class="grid gap-3 px-4 py-3 lg:px-8 lg:py-4">
							{#if notice}
								<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
									{#if notice.kind === 'confirm-rewrite'}
										<span>You edited this opening. A rewrite replaces your words.</span>
										<Button variant="outline" size="sm" onclick={() => rewrite(true)}>
											Rewrite anyway
										</Button>
										<Button variant="quiet" size="sm" onclick={() => (notice = null)}>
											Keep mine
										</Button>
									{:else if notice.kind === 'rewritten'}
										<span>New opening written.</span>
										<Button variant="quiet" size="sm" onclick={restore}>Restore previous</Button>
									{:else if notice.kind === 'rejected'}
										<span>Rejected the {notice.name} draft.</span>
										<Button variant="quiet" size="sm" onclick={undoReject}>Undo</Button>
									{:else}
										<span class="font-medium">
											{settings.dryRun ? 'Logged, not sent.' : 'Sent.'}
										</span>
										<span>Approved the email to {notice.name}.</span>
									{/if}
								</div>
							{/if}

							{#if tickNeeded}
								<label class="flex items-start gap-3 text-sm">
									<input
										type="checkbox"
										class="mt-0.5 size-4 accent-ink"
										bind:checked={app.working[selected.id].unverifiedOk}
										disabled={!!stamped}
									/>
									<span>I know this address is not verified</span>
								</label>
							{/if}
							{#if block}
								<p id="approve-why" class={['text-sm', { 'sr-only': block === TICK_REASON }]}>
									{block}
								</p>
							{/if}

							<div class="flex flex-wrap items-center gap-2">
								<Button variant="quiet" onclick={reject} disabled={!!stamped} class="mr-auto">
									Reject
								</Button>
								<Button variant="outline" onclick={() => rewrite()} disabled={!!stamped}>
									Rewrite opening
								</Button>
								<Button
									variant="primary"
									class="max-sm:w-full"
									disabled={!!block || !!stamped}
									aria-describedby={block ? 'approve-why' : undefined}
									onclick={() => (confirmOpen = true)}
								>
									Approve and send
								</Button>
							</div>
						</div>
					</div>
				</section>

				<aside class="border-t lg:col-span-3 lg:border-t-0" aria-label="Who and why">
					<DraftSource
						draft={selected}
						{startup}
						opening={w.opening}
						bind:activeFact
						onfind={findFact}
					/>
				</aside>
			{/if}
		</div>
	</div>

	<p class="sr-only" role="status" aria-live="polite">{announcement}</p>
</div>

{#if selected && w}
	<Dialog.Root bind:open={confirmOpen}>
		<Dialog.Content
			class="gap-5 rounded-panel border border-ink bg-paper p-6 text-base ring-0 sm:max-w-md"
		>
			<Dialog.Header>
				<Dialog.Title class="text-xl leading-tight">Send this email?</Dialog.Title>
				<Dialog.Description class="text-base text-ink">
					{settings.dryRun
						? 'Dry run is on, so it is logged, not sent.'
						: 'It goes out from your Gmail now.'}
				</Dialog.Description>
			</Dialog.Header>
			<dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 border-y py-3">
				<dt class="label pt-1">To</dt>
				<dd>{selected.contact.name}<span class="block text-sm break-all">{w.to}</span></dd>
				<dt class="label self-center">Subject</dt>
				<dd class="break-words">{w.subject}</dd>
				<dt class="label self-center">File</dt>
				<dd>{w.attachResume ? settings.resumeFileName : 'No attachment'}</dd>
			</dl>
			<div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
				<Button variant="outline" onclick={() => (confirmOpen = false)}>Keep editing</Button>
				<Button variant="primary" onclick={confirmApprove}>
					{settings.dryRun ? 'Approve and log' : 'Approve and send'}
				</Button>
			</div>
		</Dialog.Content>
	</Dialog.Root>
{/if}

<style>
	.field {
		display: block;
		width: 100%;
		margin-top: 4px;
		padding: 8px 0;
		border-bottom: 1px solid var(--color-line-strong);
		background: transparent;
		font-size: var(--text-md);
	}
	.field:focus-visible {
		outline: 2px solid var(--color-ink);
		outline-offset: 2px;
		border-radius: 2px;
	}
	.body {
		resize: vertical;
		line-height: 1.6;
	}
	.review-stamp {
		position: absolute;
		/* Over the opening, where the eye is when Approve is pressed. */
		top: 13rem;
		right: 2rem;
		z-index: 2;
		font-size: var(--text-xl);
		rotate: -8deg;
		animation: stamp-in 200ms var(--ease-quick) both;
	}
	@keyframes stamp-in {
		from {
			opacity: 0;
			transform: scale(1.6);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.review-stamp {
			animation: none;
		}
	}
</style>
