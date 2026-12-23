<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import EmailTag from '#lib/components/EmailTag.svelte';
	import EmptyShapes from '#lib/components/EmptyShapes.svelte';
	import DraftList from '#lib/components/review/DraftList.svelte';
	import DraftSource from '#lib/components/review/DraftSource.svelte';
	import OpeningField from '#lib/components/review/OpeningField.svelte';
	import ContactPanel from '#lib/components/review/ContactPanel.svelte';
	import {
		applyRewrite,
		factsWithQuotes,
		versionIndex,
		fullBody,
		needsTick,
		openingEdited,
		renameWorking,
		restoreOpening,
		SECOND_REASON,
		sendBlock,
		startWorking,
		switchWorking,
		templateFor,
		toAfterReveal,
		TICK_REASON,
		type Working
	} from '#lib/review.js';
	import { plainText, richHtml } from '#lib/rich.js';
	import { GMAIL_URL_SAFE_MAX, gmailComposeUrl, LINKEDIN_NOTE_MAX } from '#lib/gmail.js';
	import type { Draft, Person } from '#lib/types/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const settings = $derived(data.settings);
	const templates = $derived({
		subject: settings?.subjectTemplate ?? '',
		body: settings?.bodyTemplate ?? '{opening}',
		linkedin: settings?.linkedinTemplate ?? '{opening}'
	});
	const tplFor = (d: Draft) => templateFor(d, templates);
	const dailyLimit = $derived(settings?.dailyLimit ?? 10);
	const resumeName = $derived(settings?.resumeFileName ?? null);
	const sendsLeft = $derived(data.preview === 'limit' ? 0 : (page.data.nav?.sendsLeft ?? 0));

	/** Edits per draft, kept while the page is open. Never written back to the template. */
	const startFor = (d: Draft) => startWorking(d, tplFor(d));
	let working = $state<Record<string, Working>>(
		untrack(() => Object.fromEntries(data.drafts.map((d) => [d.id, startFor(d)])))
	);
	// Drafts that arrive after a reload of data get a working copy too.
	$effect.pre(() => {
		for (const d of data.drafts) if (!working[d.id]) working[d.id] = startFor(d);
	});

	/** Approved or rejected here: hidden at once while the server catches up. */
	let gone = $state<string[]>([]);
	/** Rejected ids, latest last, so Undo can bring back one at a time. */
	let rejected = $state<string[]>([]);
	const waiting = $derived(
		data.preview === 'empty' ? [] : data.drafts.filter((d) => !gone.includes(d.id))
	);

	let pickedId = $state<string | null>(null);
	// While the SENT stamp shows, that draft stays on screen even though it has left the queue.
	let stamped = $state<Draft | null>(null);
	const selected = $derived(
		stamped ?? waiting.find((d) => d.id === pickedId) ?? waiting[0] ?? null
	);
	const index = $derived(selected ? waiting.findIndex((d) => d.id === selected.id) : -1);
	const w = $derived(selected ? working[selected.id] : null);

	const block = $derived(selected && w ? sendBlock(w, selected, sendsLeft, dailyLimit) : null);
	const isEmail = $derived(selected?.channel !== 'linkedin');
	// The Gmail link and the saved copy are plain text; Copy email also carries bold and links.
	const message = $derived(w ? plainText(fullBody(w)) : '');
	const rich = $derived(w ? richHtml(fullBody(w)) : '');
	const fullGmailUrl = $derived(
		w ? gmailComposeUrl({ to: w.to.trim(), subject: w.subject, body: message }) : ''
	);
	// A body too long for a reliable link is copied instead, and Gmail opens with To and Subject only.
	const longEmail = $derived(isEmail && fullGmailUrl.length > GMAIL_URL_SAFE_MAX);
	const gmailUrl = $derived(
		longEmail && w
			? gmailComposeUrl({ to: w.to.trim(), subject: w.subject, body: '' })
			: fullGmailUrl
	);
	/** The draft whose Gmail window (or LinkedIn) was opened: now ask "Did you send it?". */
	let askingId = $state<string | null>(null);
	const hasTo = $derived(!!w?.to.trim());
	// With no address there is nothing to vouch for yet, so the box waits until To is filled.
	const tickNeeded = $derived(selected && w && hasTo ? needsTick(w, selected) : false);
	const verifiedNow = $derived(
		selected && w ? selected.contact.verified && w.to.trim() === selected.contact.email : false
	);

	const facts = $derived(selected && w ? factsWithQuotes(selected, w.opening) : []);
	const versions = $derived(selected?.versions ?? []);
	const chosen = $derived(selected && w ? versionIndex(selected, w.opening) : -1);
	let activeFact = $state<number | null>(null);
	let openingRef = $state<HTMLTextAreaElement | null>(null);
	let busy = $state<'rewrite' | 'sent' | null>(null);
	// Under 1280px the sources panel folds into a button so the email keeps its width.
	let sourcesOpen = $state(false);

	type Notice =
		| { kind: 'confirm-rewrite' }
		| { kind: 'confirm-version'; index: number }
		| { kind: 'rewritten'; note: string | null }
		| { kind: 'rejected'; name: string }
		| { kind: 'logged'; name: string }
		| { kind: 'copied'; what: string }
		| { kind: 'confirm-to'; email: string }
		| { kind: 'problem'; text: string };
	let notice = $state<Notice | null>(null);
	let announcement = $state('');

	const companyOf = (d: Draft) => d.company;

	async function post(id: string, body: unknown): Promise<Record<string, unknown>> {
		const res = await fetch(`/api/drafts/${id}`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		const out = (await res.json().catch(() => null)) as Record<string, unknown> | null;
		if (!res.ok)
			throw new Error(
				typeof out?.message === 'string' ? out.message : `The app answered ${res.status}.`
			);
		return out ?? {};
	}

	function fail(e: unknown) {
		const text = e instanceof Error ? e.message : 'Something went wrong.';
		// The notice is role="alert", so it announces itself; the status line would say it twice.
		notice = { kind: 'problem', text };
		announcement = '';
	}

	async function focusTitle() {
		await tick();
		document.getElementById('draft-title')?.focus();
	}

	function pick(id: string) {
		if (stamped) return;
		pickedId = id;
		activeFact = null;
		if (notice?.kind !== 'rejected') notice = null;
	}

	function step(dir: 1 | -1) {
		const next = waiting[index + dir];
		if (next) pick(next.id);
	}

	function findFact(i: number) {
		const quote = facts[i]?.quote;
		if (!quote || !w || !openingRef) return;
		const at = w.opening.toLowerCase().indexOf(quote.toLowerCase());
		if (at < 0) return;
		openingRef.focus();
		openingRef.setSelectionRange(at, at + quote.length);
	}

	function rename(name: string) {
		if (!selected || !w) return;
		working[selected.id] = renameWorking(w, selected, tplFor(selected), name);
	}

	async function rewrite(force = false) {
		if (!selected || !w || busy) return;
		if (!force && openingEdited(w)) {
			notice = { kind: 'confirm-rewrite' };
			announcement = 'You edited this opening. Rewrite it anyway?';
			return;
		}
		const id = selected.id;
		busy = 'rewrite';
		notice = null;
		announcement = 'Writing a new opening.';
		try {
			const out = await post(id, { action: 'rewrite', current: w.opening });
			if (typeof out.opening !== 'string') throw new Error('The new opening did not arrive.');
			working[id] = applyRewrite(working[id], out.opening);
			await invalidateAll();
			// The backup wrote it: say why, so a broken main model is not hidden.
			const note =
				typeof out.fallback === 'string' && typeof out.model === 'string'
					? `Written by ${out.model} because ${out.fallback}`
					: null;
			notice = { kind: 'rewritten', note };
			announcement = 'New opening written. The previous one can be restored.';
		} catch (e) {
			fail(e);
		} finally {
			busy = null;
		}
	}

	/** Swaps in one of the AI's versions. Words the user typed are only replaced after asking. */
	function chooseVersion(index: number, force = false) {
		const v = versions[index];
		if (!selected || !w || !v) return;
		if (!force && chosen === -1 && openingEdited(w)) {
			notice = { kind: 'confirm-version', index };
			announcement = `You edited this opening. Use version ${index + 1} anyway?`;
			return;
		}
		working[selected.id] = applyRewrite(w, v.opening);
		notice = null;
		activeFact = null;
		announcement = `Version ${index + 1} is in the email.`;
	}

	function restore() {
		if (!selected || !w) return;
		working[selected.id] = restoreOpening(w);
		notice = null;
		announcement = 'Previous opening restored.';
	}

	async function reject() {
		if (!selected || stamped) return;
		const id = selected.id;
		const name = companyOf(selected);
		const next = waiting[index + 1] ?? waiting[index - 1] ?? null;
		gone.push(id);
		pickedId = next?.id ?? null;
		try {
			await post(id, { action: 'reject' });
			rejected.push(id);
			notice = { kind: 'rejected', name };
			announcement = `Rejected the ${name} draft.${next ? ` Now showing ${companyOf(next)}.` : ''}`;
			void focusTitle();
		} catch (e) {
			gone = gone.filter((x) => x !== id);
			pickedId = id;
			fail(e);
		}
		await invalidateAll();
	}

	async function undoReject() {
		const id = rejected.at(-1);
		if (!id) return;
		try {
			await post(id, { action: 'unreject' });
			rejected.pop();
			await invalidateAll();
			gone = gone.filter((x) => x !== id);
			pickedId = id;
			notice = null;
			const back = data.drafts.find((d) => d.id === id);
			announcement = `Undone. The ${back ? companyOf(back) : ''} draft is back.`;
			void focusTitle();
		} catch (e) {
			fail(e);
		}
	}

	/** With html, Gmail gets clickable links and bold on paste; other apps get the plain text. */
	async function copy(text: string, what: string, html?: string) {
		try {
			if (html && typeof ClipboardItem !== 'undefined')
				await navigator.clipboard.write([
					new ClipboardItem({
						'text/html': new Blob([html], { type: 'text/html' }),
						'text/plain': new Blob([text], { type: 'text/plain' })
					})
				]);
			else await navigator.clipboard.writeText(text);
			announcement = `${what} copied.`;
			notice = { kind: 'copied', what };
		} catch {
			fail(new Error(`Could not copy the ${what.toLowerCase()}. Select it and copy by hand.`));
		}
	}

	function opened() {
		if (selected) askingId = selected.id;
		announcement = 'Did you send it? Answer below when you are back.';
	}

	/** "Yes, sent": saves the exact text and moves it to Track replies. */
	async function markSent() {
		if (!selected || !w || block || stamped || busy) return;
		const draft = selected;
		const next = waiting[index + 1] ?? waiting[index - 1] ?? null;
		busy = 'sent';
		try {
			await post(draft.id, {
				action: 'sent',
				email: {
					name: w.name,
					to: draft.channel === 'email' ? w.to.trim() : '',
					subject: w.subject,
					opening: w.opening,
					body: plainText(fullBody(w)),
					unverifiedOk: w.unverifiedOk,
					secondOk: w.secondOk
				}
			});
		} catch (e) {
			busy = null;
			fail(e);
			return;
		}
		busy = null;
		askingId = null;
		gone.push(draft.id);
		stamped = draft;
		notice = { kind: 'logged', name: w.name };
		announcement = `Marked as sent: the message to ${w.name}. It is on Track replies.`;
		void invalidateAll();
		// Long enough to see the stamp land, short enough for a daily routine.
		setTimeout(() => {
			stamped = null;
			pickedId = next?.id ?? null;
			void focusTitle();
		}, 900);
	}

	/** A revealed address fills To; words the user typed there are only replaced after asking. */
	function revealed(email: string) {
		if (!selected || !w) return;
		const what = toAfterReveal(w.to, email);
		if (what === 'fill') {
			working[selected.id].to = email;
			announcement = `Found ${email}. It is in To.`;
		} else if (what === 'ask') {
			notice = { kind: 'confirm-to', email };
			announcement = `Found ${email}. Replace the address you typed?`;
		}
	}

	function useFound(email: string) {
		if (selected) working[selected.id].to = email;
		notice = null;
		announcement = `${email} is in To.`;
	}

	function switched(person: Person) {
		if (!selected || !w) return;
		working[selected.id] = switchWorking(w, selected, tplFor(selected), person);
		notice = null;
		announcement = `Now writing to ${person.name}.`;
	}

	/** The draft became a LinkedIn note: start its working copy again from the LinkedIn template. */
	function toLinkedin() {
		const d = selected && data.drafts.find((x) => x.id === selected.id);
		if (!d) return;
		working[d.id] = startFor(d);
		announcement = 'This is now a LinkedIn message.';
	}

	async function typeTo() {
		await tick();
		document.getElementById('f-to')?.focus();
	}
</script>

<svelte:head><title>Check emails | Rizzume</title></svelte:head>

{#snippet draftCount()}
	{#if index >= 0}
		Draft <span class="tnum">{index + 1}</span> of <span class="tnum">{waiting.length}</span>
	{:else}
		Sent
	{/if}
{/snippet}

<div class="flex flex-1 flex-col">
	<div class="mx-auto w-full max-w-app px-4 pt-6 pb-5 lg:px-8 lg:pt-8">
		<h1 class="section-head">Does this sound like you?</h1>
		<p class="mt-2 text-muted">
			Read it, fix it, open it in Gmail and send it yourself. Rizzume never sends.
		</p>
	</div>

	<div class="flex flex-1 flex-col">
		<div
			class="relative mx-auto grid w-full max-w-app flex-1 border-t lg:grid-cols-[13.5rem_minmax(0,1fr)_18rem] lg:grid-rows-[auto_1fr] xl:grid-cols-[14rem_minmax(0,1fr)_19rem]"
		>
			{#if data.preview === 'loading'}
				<div class="border-b lg:border-b-0" aria-hidden="true">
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
				<div class="space-y-4 px-5 py-5 max-xl:hidden" aria-hidden="true">
					<div class="h-5 w-1/2 rounded-panel bg-sand"></div>
					<div class="h-20 rounded-panel bg-sand"></div>
				</div>
			{:else if data.preview === 'error'}
				<div class="px-4 py-12 lg:col-span-2 lg:px-8" role="alert">
					<h2 class="heading-panel min-w-0 break-words">Drafts did not load</h2>
					<p class="mt-3 max-w-[52ch] text-lg">
						The database did not answer. Start it with docker compose up -d, then try again.
					</p>
					<Button href={resolve('/review')} variant="outline" class="mt-6">Try again</Button>
				</div>
			{:else if !selected || !w}
				<div class="px-4 py-12 lg:col-span-2 lg:px-8">
					<EmptyShapes class="h-12 w-auto" />
					<h2 class="heading-panel mt-8 min-w-0 break-words">No emails to check</h2>
					<p class="mt-3 max-w-[52ch] text-lg">
						A draft appears here after you keep a startup, choose a person and press Write email.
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
				<aside class="border-b lg:row-span-2 lg:border-b-0" aria-label="Drafts waiting">
					<DraftList drafts={waiting} selectedId={selected.id} onselect={pick} />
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

				<!-- Below 1024px the Contact section comes before the email; from 1024px it sits under the sources. -->
				<div class="border-b lg:col-start-3 lg:row-start-2 lg:border-b-0">
					<ContactPanel
						draft={selected}
						{hasTo}
						onrevealed={revealed}
						onswitched={switched}
						onlinkedin={toLinkedin}
						ontype={() => void typeTo()}
						oncopy={(email: string) => copy(email, 'Email address')}
					/>
				</div>

				<section
					class="relative flex flex-col bg-desk lg:col-start-2 lg:row-span-2 lg:row-start-1"
					aria-labelledby="draft-title"
				>
					<div class="flex-1 px-4 pt-5 pb-6 lg:px-8">
						<div class="relative mx-auto max-w-[46rem]">
							<div inert={!!stamped}>
								<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
									<h2
										id="draft-title"
										tabindex="-1"
										class="min-w-0 text-lg leading-snug font-medium break-words outline-none focus-visible:outline-2"
									>
										{w.name.trim() || 'Someone'}{#if selected.contact.role}, {selected.contact
												.role}{/if} at {companyOf(selected)}
									</h2>
									{#if selected.isSample}
										<span class="tag border border-line-strong bg-paper text-ink">Sample</span>
									{/if}
									{#if !isEmail}
										<span class="tag border border-line-strong bg-paper text-ink">
											LinkedIn message
										</span>
									{:else if !hasTo}
										<span class="tag border border-line-strong bg-paper text-ink">
											No email yet
										</span>
									{:else if verifiedNow}
										<EmailTag verification="verified" />
									{:else}
										<EmailTag
											verification={w.to.trim() === selected.contact.email
												? selected.contact.verification
												: 'unverified'}
										/>
									{/if}
									{#if selected.type === 'follow_up'}
										<span class="tag border border-line-strong bg-paper text-ink">Follow-up</span>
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

								<article class="sheet mt-3" aria-label="Email to {w.name || companyOf(selected)}">
									<div class="head-line">
										<label for="f-name">Name</label>
										<input
											id="f-name"
											class="edit"
											type="text"
											autocomplete="off"
											placeholder="The founder’s full name"
											aria-describedby="f-name-hint"
											value={w.name}
											oninput={(e) => rename(e.currentTarget.value)}
										/>
									</div>
									<p id="f-name-hint" class="sr-only">
										{selected.contact.name
											? 'Suggested from their site. Fills the first name in the greeting.'
											: 'Their site listed no founder. Type the name.'}
									</p>
									{#if isEmail}
										<div class="head-line">
											<label for="f-to">To</label>
											<input
												id="f-to"
												class="edit"
												type="email"
												autocomplete="off"
												placeholder="Type their work email"
												aria-describedby="edit-hint"
												bind:value={working[selected.id].to}
											/>
										</div>
										<div class="head-line">
											<label for="f-subject">Subject</label>
											<!-- A textarea so a long subject wraps instead of being cut off; Enter adds no line. -->
											<textarea
												id="f-subject"
												class="edit body font-medium"
												rows="1"
												aria-describedby="edit-hint"
												onkeydown={(e) => e.key === 'Enter' && e.preventDefault()}
												bind:value={working[selected.id].subject}></textarea>
										</div>
									{:else}
										<p class="head-line">
											<span class="text-sm text-muted">On</span>
											<!-- eslint-disable svelte/no-navigation-without-resolve -- external LinkedIn link -->
											<a
												class="underline"
												href={selected.contact.linkedinUrl}
												target="_blank"
												rel="noopener noreferrer"
											>
												LinkedIn<span class="sr-only"> (opens in a new tab)</span>
											</a>
											<!-- eslint-enable svelte/no-navigation-without-resolve -->
										</p>
									{/if}

									<div class="message">
										{#if w.greeting}
											<textarea
												id="f-greeting"
												class="edit body"
												aria-label="Greeting"
												aria-describedby="edit-hint"
												rows="1"
												bind:value={working[selected.id].greeting}></textarea>
										{/if}
										<div class="ai">
											<p id="f-opening-note" class="ai-note">Written by AI, check this part</p>
											<p id="f-opening-hint" class="sr-only">
												Highlighted words come from a saved fact.
											</p>
											{#if versions.length > 1}
												<div class="versions" role="group" aria-label="Choose an opening">
													{#each versions as v, i (i)}
														<Button
															size="sm"
															variant="outline"
															class={chosen === i ? 'pressed' : ''}
															aria-pressed={chosen === i}
															onclick={() => chooseVersion(i)}
														>
															<span>Version {i + 1}<span class="angle">: {v.angle}</span></span>
														</Button>
													{/each}
												</div>
											{/if}
											<OpeningField
												id="f-opening"
												label="Opening, written by AI"
												describedby="f-opening-note f-opening-hint"
												{facts}
												{activeFact}
												onhoverfact={(f: number | null) => (activeFact = f)}
												bind:value={working[selected.id].opening}
												bind:ref={openingRef}
											/>
										</div>

										<textarea
											id="f-body"
											class="edit body"
											aria-label="Body"
											aria-describedby="edit-hint"
											rows={w.rest.split('\n').length + 2}
											bind:value={working[selected.id].rest}></textarea>

										{#if isEmail}
											<p class="attach text-sm">
												{#if resumeName}
													<a class="font-medium underline" href={resolve('/resume')} download>
														Download resume
													</a>
													<span class="text-muted">
														Gmail links cannot attach files, so attach {resumeName} by hand.
													</span>
												{:else}
													<span>
														No resume yet. <a class="underline" href={resolve('/settings')}>
															Add it in Settings
														</a>.
													</span>
												{/if}
											</p>
										{:else}
											<p class="attach text-sm" aria-live="polite">
												<span
													class="tnum {message.length > LINKEDIN_NOTE_MAX
														? 'font-medium'
														: 'text-muted'}"
												>
													{message.length} / {LINKEDIN_NOTE_MAX} characters
												</span>
											</p>
										{/if}
									</div>
								</article>
							</div>

							{#if stamped}
								<p class="review-stamp stamp-mark" aria-hidden="true">Sent</p>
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
										<Button variant="outline" size="sm" onclick={() => void rewrite(true)}>
											Rewrite anyway
										</Button>
										<Button variant="quiet" size="sm" onclick={() => (notice = null)}>
											Keep mine
										</Button>
									{:else if notice.kind === 'confirm-version'}
										<span>
											You edited this opening. Version {notice.index + 1} replaces your words.
										</span>
										<Button
											variant="outline"
											size="sm"
											onclick={() =>
												notice?.kind === 'confirm-version' && chooseVersion(notice.index, true)}
										>
											Use version {notice.index + 1}
										</Button>
										<Button variant="quiet" size="sm" onclick={() => (notice = null)}>
											Keep mine
										</Button>
									{:else if notice.kind === 'rewritten'}
										<span>
											New opening written.
											{#if notice.note}<span class="block text-muted">{notice.note}</span>{/if}
										</span>
										<Button variant="quiet" size="sm" onclick={restore}>Restore previous</Button>
									{:else if notice.kind === 'rejected'}
										<span>Rejected the {notice.name} draft.</span>
										<Button variant="quiet" size="sm" onclick={undoReject}>Undo</Button>
									{:else if notice.kind === 'problem'}
										<span role="alert">
											<span class="font-medium">Not done.</span>
											{notice.text}
										</span>
									{:else if notice.kind === 'confirm-to'}
										<span>Found {notice.email}. Replace the address you typed in To?</span>
										<Button
											variant="outline"
											size="sm"
											onclick={() => notice?.kind === 'confirm-to' && useFound(notice.email)}
										>
											Use {notice.email}
										</Button>
										<Button variant="quiet" size="sm" onclick={() => (notice = null)}>
											Keep mine
										</Button>
									{:else if notice.kind === 'copied'}
										<span>{notice.what} copied.</span>
									{:else}
										<span class="font-medium">Marked as sent.</span>
										<span>The message to {notice.name} is on Track replies.</span>
									{/if}
								</div>
							{/if}

							{#if tickNeeded}
								<label class="flex items-start gap-3 text-sm">
									<input
										type="checkbox"
										class="mt-0.5 size-4 accent-ink"
										bind:checked={working[selected.id].unverifiedOk}
										disabled={!!stamped}
									/>
									<span>I know this address is not verified</span>
								</label>
							{/if}
							{#if selected.othersContacted.length > 0}
								<label class="flex items-start gap-3 text-sm">
									<input
										type="checkbox"
										class="mt-0.5 size-4 accent-ink"
										bind:checked={working[selected.id].secondOk}
										disabled={!!stamped}
									/>
									<span>
										You already wrote to {selected.othersContacted.join(', ')} at {selected.company}.
										Write to {w.name || 'this person'} too
									</span>
								</label>
							{/if}
							{#if block}
								<p
									id="send-why"
									class={[
										'text-sm',
										{ 'sr-only': block === TICK_REASON || block === SECOND_REASON }
									]}
								>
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
									onclick={() => void rewrite()}
									disabled={!!stamped || busy !== null}
									class="max-md:ml-auto"
								>
									{busy === 'rewrite' ? 'Rewriting…' : 'Rewrite opening'}
								</Button>
								{#if block || stamped}
									<Button
										variant={hasTo || !isEmail ? 'primary' : 'outline'}
										class="max-sm:w-full"
										disabled
										aria-describedby={block ? 'send-why' : undefined}
									>
										{longEmail ? 'Copy email' : isEmail ? 'Open in Gmail' : 'Open LinkedIn'}
									</Button>
								{:else}
									{#if longEmail}
										<Button
											variant="primary"
											class="max-sm:w-full"
											onclick={() => copy(message, 'Email', rich)}
											aria-describedby="long-email"
										>
											Copy email
										</Button>
									{/if}
									<Button
										variant={longEmail ? 'outline' : 'primary'}
										class="max-sm:w-full"
										href={isEmail ? gmailUrl : selected.contact.linkedinUrl}
										target="_blank"
										rel="noopener noreferrer"
										onclick={opened}
									>
										{isEmail ? 'Open in Gmail' : 'Open LinkedIn'}<span class="sr-only">
											(opens in a new tab)
										</span>
									</Button>
								{/if}
							</div>

							{#if longEmail && !block && !stamped}
								<p id="long-email" class="text-sm text-muted">
									This email is too long for a Gmail link. Copy it, open Gmail, then paste it into
									the body.
								</p>
							{/if}

							<div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
								{#if isEmail}
									<details>
										<summary class="cursor-pointer underline">Copy parts</summary>
										<div class="mt-1 flex flex-wrap gap-x-4 gap-y-1">
											<button
												type="button"
												class="underline"
												onclick={() => copy(w.to.trim(), 'Address')}
											>
												Copy To
											</button>
											<button
												type="button"
												class="underline"
												onclick={() => copy(w.subject, 'Subject')}
											>
												Copy subject
											</button>
											<button
												type="button"
												class="underline"
												onclick={() => copy(message, 'Body', rich)}
											>
												Copy body
											</button>
										</div>
									</details>
									{#if resumeName}
										<a class="underline" href={resolve('/resume')} download>Download resume</a>
									{/if}
								{:else}
									<button type="button" class="underline" onclick={() => copy(message, 'Message')}>
										Copy message
									</button>
								{/if}
							</div>

							{#if askingId === selected.id && !stamped}
								<div
									class="flex flex-wrap items-center gap-2 border-t pt-3"
									role="group"
									aria-labelledby="ask-sent"
								>
									<p id="ask-sent" class="mr-auto font-medium">Did you send it?</p>
									<Button variant="quiet" size="sm" onclick={() => (askingId = null)}>
										Not yet
									</Button>
									<Button
										variant="primary"
										size="sm"
										onclick={() => void markSent()}
										disabled={busy !== null || !!block}
									>
										{busy === 'sent' ? 'Saving…' : 'Yes, sent'}
									</Button>
								</div>
							{/if}
						</div>
					</div>
				</section>

				<aside
					id="sources"
					class="border-t lg:col-start-3 lg:row-start-1 lg:border-t-0 lg:border-b {sourcesOpen
						? ''
						: 'hidden'} xl:block"
					aria-label="Where this came from"
				>
					<DraftSource
						draft={{ ...selected, facts }}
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
	.versions {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 8px;
	}
	.versions :global(.pressed) {
		background: var(--color-periwinkle);
		border-color: var(--color-ink);
	}
	/* The angle is a hint; on a phone the buttons stay short. */
	@media (max-width: 39.99rem) {
		.angle {
			display: none;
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
