<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import EmptyShapes from '#lib/components/EmptyShapes.svelte';
	import PageHead from '#lib/components/PageHead.svelte';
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
	const w = $derived(selected ? app.working[selected.id] : null);

	const block = $derived(
		selected && w ? approveBlock(w, selected, sendsLeft, settings.dailyLimit) : null
	);
	const tickNeeded = $derived(selected && w ? needsTick(w, selected) : false);

	let activeFact = $state<number | null>(null);
	let openingRef = $state<HTMLTextAreaElement | null>(null);
	let confirmOpen = $state(false);
	// Under 1280px the sources panel folds into a button so the email keeps its width.
	let sourcesOpen = $state(false);
	const approveLabel = $derived(settings.dryRun ? 'Approve (practice)' : 'Approve and send');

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
		const result = settings.dryRun ? 'Saved, not sent' : 'Sent';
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

<svelte:head><title>Check emails | Rizzume</title></svelte:head>

{#snippet draftCount()}
	{#if index >= 0}
		Draft <span class="tnum">{index + 1}</span> of <span class="tnum">{waiting.length}</span>
	{:else}
		Approved
	{/if}
{/snippet}

<div class="flex flex-1 flex-col">
	<PageHead title="Check emails" line="Read it, fix it, then approve it." />

	<div class="flex flex-1 flex-col">
		<div
			class="relative mx-auto grid w-full max-w-app flex-1 border-x lg:grid-cols-[13.5rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)_19rem] {sourcesOpen
				? 'lg:grid-cols-[13.5rem_minmax(0,1fr)_18rem]'
				: ''}"
		>
			{#if data.preview === 'loading'}
				<div class="border-b lg:border-r lg:border-b-0" aria-hidden="true">
					{#each [0, 1, 2] as i (i)}
						<div class="border-b px-4 py-4 lg:px-5">
							<div class="h-5 w-2/3 rounded-panel bg-sand"></div>
						</div>
					{/each}
				</div>
				<div class="bg-desk px-4 py-6 lg:px-8" aria-busy="true">
					<p class="sr-only" role="status">Loading drafts</p>
					<div class="mx-auto max-w-[46rem] space-y-4" aria-hidden="true">
						<div class="h-6 w-1/2 rounded-panel bg-sand"></div>
						<div class="h-96 rounded-panel border bg-sheet"></div>
					</div>
				</div>
				<div class="space-y-4 border-l px-5 py-5 max-xl:hidden" aria-hidden="true">
					<div class="h-5 w-1/2 rounded-panel bg-sand"></div>
					<div class="h-20 rounded-panel bg-sand"></div>
				</div>
			{:else if data.preview === 'error'}
				<div class="px-4 py-12 lg:col-span-2 lg:px-8" role="alert">
					<h2 class="heading-panel min-w-0 break-words">Drafts did not load</h2>
					<p class="mt-3 max-w-[52ch] text-lg">
						The database did not answer. Nothing was sent, and your edits from before are safe.
					</p>
					<Button href={resolve('/review')} variant="outline" class="mt-6">Try again</Button>
				</div>
			{:else if !selected || !w}
				<div class="px-4 py-12 lg:col-span-2 lg:px-8">
					<EmptyShapes class="h-12 w-auto" />
					<h2 class="heading-panel mt-8 min-w-0 break-words">No emails to check</h2>
					<p class="mt-3 max-w-[52ch] text-lg">
						A draft appears here after you keep a startup and its research is done.
					</p>
					<div class="mt-6 flex flex-wrap items-center gap-4">
						<Button href={resolve('/today')} variant="primary">Pick startups</Button>
						{#if notice?.kind === 'rejected'}
							<p class="text-sm">
								Rejected the {notice.name} draft.
								<Button variant="quiet" size="sm" onclick={undoReject}>Undo</Button>
							</p>
						{/if}
					</div>
				</div>
			{:else}
				<aside class="border-b lg:border-r lg:border-b-0" aria-label="Drafts waiting">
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
						<p class="text-sm font-medium">{@render draftCount()}</p>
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

				<section class="relative flex flex-col bg-desk" aria-labelledby="draft-title">
					<div class="flex-1 px-4 pt-5 pb-6 lg:px-8">
						<div class="relative mx-auto max-w-[46rem]">
							<div inert={!!stamped}>
								<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
									<h2
										id="draft-title"
										tabindex="-1"
										class="min-w-0 text-lg leading-snug font-medium break-words outline-none focus-visible:outline-2"
									>
										{selected.contact.name}, {selected.contact.role} at {companyOf(selected)}
									</h2>
									{#if selected.contact.verified}
										<span class="tag bg-green text-paper">Email verified</span>
									{:else}
										<span class="tag border border-gold bg-paper text-ink">Email not verified</span>
									{/if}
								</div>
								<div class="mt-1 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
									<p id="edit-hint" class="text-sm text-muted">
										Click any text to edit. Changes stay in this email.
									</p>
									<button
										type="button"
										class="text-sm font-medium whitespace-nowrap underline underline-offset-4 xl:hidden"
										aria-expanded={sourcesOpen}
										aria-controls="sources"
										onclick={() => (sourcesOpen = !sourcesOpen)}
									>
										{sourcesOpen ? 'Hide sources' : 'Show sources'}
									</button>
								</div>

								<article class="sheet mt-3" aria-label="Email to {selected.contact.name}">
									<div class="head-line">
										<label for="f-to">To</label>
										<input
											id="f-to"
											class="edit"
											type="email"
											autocomplete="off"
											aria-describedby="edit-hint"
											bind:value={app.working[selected.id].to}
										/>
									</div>
									<div class="head-line">
										<label for="f-subject">Subject</label>
										<input
											id="f-subject"
											class="edit font-medium"
											type="text"
											aria-describedby="edit-hint"
											bind:value={app.working[selected.id].subject}
										/>
									</div>

									<div class="message">
										<div class="ai">
											<p id="f-opening-note" class="ai-note">Written by AI, check this part</p>
											<p id="f-opening-hint" class="sr-only">
												Highlighted words come from a saved fact.
											</p>
											<OpeningField
												id="f-opening"
												label="Opening, written by AI"
												describedby="f-opening-note f-opening-hint"
												facts={selected.facts}
												{activeFact}
												onhoverfact={(f: number | null) => (activeFact = f)}
												bind:value={app.working[selected.id].opening}
												bind:ref={openingRef}
											/>
										</div>

										<textarea
											id="f-body"
											class="edit body"
											aria-label="Body"
											aria-describedby="edit-hint"
											rows={w.body.split('\n').length + 2}
											bind:value={app.working[selected.id].body}></textarea>

										<label class="attach">
											<input
												type="checkbox"
												class="size-4 accent-ink"
												bind:checked={app.working[selected.id].attachResume}
											/>
											<span class="font-medium">{settings.resumeFileName}</span>
											<span class="text-sm text-muted">
												{w.attachResume ? 'attached' : 'not attached'}
											</span>
										</label>
									</div>
								</article>
							</div>

							{#if stamped}
								<p class="review-stamp stamp-mark" aria-hidden="true">Approved</p>
							{/if}
						</div>
					</div>

					<!-- Sticky so Approve is always in reach; on small screens it rides above the step bar. -->
					<div
						class="sticky bottom-[calc(var(--app-bar)+env(safe-area-inset-bottom))] z-30 border-t bg-paper"
					>
						<div class="mx-auto grid max-w-[50rem] gap-3 px-4 py-3 lg:px-8">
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
											{settings.dryRun ? 'Saved, not sent.' : 'Sent.'}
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
								<Button variant="quiet" onclick={reject} disabled={!!stamped} class="px-0">
									Reject
								</Button>
								<p class="mr-auto ml-4 text-sm text-muted max-md:hidden">{@render draftCount()}</p>
								<Button
									variant="outline"
									onclick={() => rewrite()}
									disabled={!!stamped}
									class="max-md:ml-auto"
								>
									Rewrite opening
								</Button>
								<Button
									variant="primary"
									class="max-sm:w-full"
									disabled={!!block || !!stamped}
									aria-describedby={block ? 'approve-why' : undefined}
									onclick={() => (confirmOpen = true)}
								>
									{approveLabel}
								</Button>
							</div>
						</div>
					</div>
				</section>

				<aside
					id="sources"
					class="border-t lg:border-t-0 lg:border-l {sourcesOpen ? '' : 'hidden'} xl:block"
					aria-label="Where this came from"
				>
					<DraftSource draft={selected} opening={w.opening} bind:activeFact onfind={findFact} />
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
				<Dialog.Title class="text-xl leading-tight">
					{settings.dryRun ? 'Approve this email?' : 'Send this email?'}
				</Dialog.Title>
				<Dialog.Description class="text-base text-ink">
					{settings.dryRun
						? 'Practice mode is on, so it is only saved, not sent.'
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
				<Button variant="primary" onclick={confirmApprove}>{approveLabel}</Button>
			</div>
		</Dialog.Content>
	</Dialog.Root>
{/if}

<style>
	.tag {
		display: inline-flex;
		align-items: center;
		height: 24px;
		padding-inline: 12px;
		border-radius: 999px;
		font-size: var(--text-label);
		font-weight: 500;
	}
	/* The email as a real message: one white sheet, no boxes inside it. */
	.sheet {
		padding: 8px 16px 16px;
		border: 1px solid var(--color-line);
		border-radius: var(--radius-panel);
		background: var(--color-sheet);
		font-size: var(--text-md);
		line-height: 1.6;
	}
	.head-line {
		display: grid;
		grid-template-columns: 4.25rem minmax(0, 1fr);
		align-items: baseline;
		border-bottom: 1px solid var(--color-line);
		padding-block: 4px;
	}
	.head-line label {
		color: var(--color-muted);
		font-size: var(--text-sm);
	}
	.message {
		display: grid;
		gap: 1.2em;
		padding-top: 16px;
	}
	/* Every editable run of text: borderless until pointed at, so the sheet reads as one email. */
	.edit {
		display: block;
		width: 100%;
		padding: 2px 0;
		background: transparent;
		color: var(--color-ink);
		border-radius: 2px;
	}
	.edit:hover {
		outline: 1px solid var(--color-line-strong);
		outline-offset: 3px;
	}
	.edit:focus-visible {
		outline: 2px solid var(--color-line-strong);
		outline-offset: 3px;
	}
	.body {
		resize: none;
		field-sizing: content;
	}
	/* The AI-written part: a thin orange line in the margin, and a note above it. */
	.ai {
		position: relative;
	}
	.ai::before {
		content: '';
		position: absolute;
		inset-block: 2px;
		left: -10px;
		width: 2px;
		border-radius: 2px;
		background: var(--color-orange);
	}
	.ai-note {
		margin-bottom: 2px;
		color: var(--color-muted);
		font-size: var(--text-label);
		line-height: 1.4;
	}
	.attach {
		display: flex;
		align-items: center;
		gap: 12px;
		padding-top: 12px;
		border-top: 1px solid var(--color-line);
		font-size: var(--text-base);
	}
	@media (min-width: 40rem) {
		.sheet {
			padding: 12px 32px 20px;
		}
		.ai::before {
			left: -16px;
		}
	}
	.review-stamp {
		position: absolute;
		/* Over the opening, where the eye is when Approve is pressed. */
		top: 9rem;
		right: 1.5rem;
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
