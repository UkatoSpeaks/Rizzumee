<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import EmailTag from '#lib/components/EmailTag.svelte';
	import PageHead from '#lib/components/PageHead.svelte';
	import { amountOf, daysAgo, formatDate } from '#lib/format.js';
	import type { Person } from '#lib/types/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const detail = $derived(data.detail);
	const s = $derived(detail?.startup ?? null);
	const kept = $derived(s !== null && ['kept', 'drafted', 'needs_fact'].includes(s.status));

	/** Which person a request is running for, and messages per person. */
	let busy = $state<string | null>(null);
	let notes = $state<Record<number, string>>({});
	let confirmFor = $state<{ id: number; message: string } | null>(null);
	let pageNote = $state('');
	let announcement = $state('');

	async function call(url: string, body: unknown): Promise<Record<string, unknown>> {
		const res = await fetch(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		const out = ((await res.json().catch(() => null)) ?? {}) as Record<string, unknown>;
		if (!res.ok)
			throw new Error(
				typeof out.message === 'string' ? out.message : `The app answered ${res.status}.`
			);
		return out;
	}

	const say = (text: string) => (announcement = text);

	async function reveal(p: Person, confirm = false) {
		if (busy) return;
		busy = `reveal-${p.id}`;
		confirmFor = null;
		notes[p.id] = '';
		say(`Looking for ${p.name}'s email.`);
		try {
			const out = await call(`/api/contacts/${p.id}`, { action: 'reveal', confirm });
			if (out.status === 'confirm' && typeof out.message === 'string') {
				confirmFor = { id: p.id, message: out.message };
				say(out.message);
			} else if (out.status === 'busy')
				notes[p.id] = 'A search for this person is already running.';
			else if (out.status === 'retry')
				notes[p.id] = typeof out.problem === 'string' ? out.problem : 'Try again later.';
			else if (out.status === 'not_found')
				notes[p.id] = 'No email found. Nothing more will be spent on this person.';
			say(notes[p.id] || `Search for ${p.name} finished.`);
		} catch (e) {
			notes[p.id] = e instanceof Error ? e.message : 'The search failed.';
			say(notes[p.id]);
		} finally {
			busy = null;
			await invalidateAll();
		}
	}

	async function draft(p: Person, channel: 'email' | 'linkedin') {
		if (busy) return;
		busy = `draft-${p.id}`;
		notes[p.id] = '';
		say(`Writing the ${channel === 'email' ? 'email' : 'LinkedIn message'} to ${p.name}.`);
		try {
			const out = await call(`/api/contacts/${p.id}`, { action: 'draft', channel });
			if (out.status === 'needs_fact') {
				notes[p.id] =
					'No saved fact is good enough to open with. Add one on Pick startups under Decided.';
				say(notes[p.id]);
			} else await goto(resolve('/review'));
		} catch (e) {
			notes[p.id] = e instanceof Error ? e.message : 'The draft was not written.';
			say(notes[p.id]);
		} finally {
			busy = null;
			await invalidateAll();
		}
	}

	async function submit(
		e: SubmitEvent & { currentTarget: HTMLFormElement },
		key: string,
		url: string,
		body: (f: FormData) => Record<string, unknown>,
		done: string
	) {
		e.preventDefault();
		if (busy) return;
		const form = e.currentTarget;
		busy = key;
		pageNote = '';
		try {
			await call(url, body(new FormData(form)));
			form.reset();
			pageNote = done;
		} catch (err) {
			pageNote = err instanceof Error ? err.message : 'Not saved.';
		} finally {
			busy = null;
			say(pageNote);
			await invalidateAll();
		}
	}

	const field = (f: FormData, k: string) => {
		const v = f.get(k);
		return typeof v === 'string' ? v : '';
	};

	async function decide(action: 'keep' | 'skip') {
		if (!s || busy) return;
		busy = action;
		try {
			await call(`/api/startups/${s.id}`, { action });
			pageNote = action === 'keep' ? 'Kept. Choose a person below.' : 'Skipped.';
		} catch (e) {
			pageNote = e instanceof Error ? e.message : 'Not saved.';
		} finally {
			busy = null;
			say(pageNote);
			await invalidateAll();
		}
	}
</script>

<svelte:head><title>{s?.name ?? 'Startup'} | Rizzume</title></svelte:head>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the plain href links on this page are external (site, LinkedIn, sources); app links use resolve() -->

<div class="flex flex-1 flex-col">
	<PageHead
		title={s?.name ?? 'Startup'}
		line={s
			? [
					s.round ?? 'Round unknown',
					amountOf(s),
					s.fundedAt ? `funded ${daysAgo(s.fundedAt, new Date())}` : null
				]
					.filter(Boolean)
					.join(', ')
			: 'This startup did not load.'}
	>
		{#if s?.status === 'new'}
			<div class="flex gap-2">
				<Button variant="outline" size="sm" onclick={() => decide('skip')} disabled={busy !== null}>
					Skip
				</Button>
				<Button variant="primary" size="sm" onclick={() => decide('keep')} disabled={busy !== null}>
					Keep
				</Button>
			</div>
		{:else if s}
			<p class="text-sm text-muted">{s.status === 'skipped' ? 'Skipped' : 'Kept'}</p>
		{/if}
	</PageHead>

	<div class="mx-auto grid w-full max-w-app flex-1 border-x lg:grid-cols-12">
		{#if data.loadError || !s || !detail}
			<div class="px-4 py-12 lg:col-span-12 lg:px-8" role="alert">
				<h2 class="heading-panel">The startup did not load</h2>
				<p class="mt-3 max-w-[52ch] text-lg">
					The database did not answer. Start it with docker compose up -d, then try again.
				</p>
				<Button href={resolve('/today')} variant="outline" class="mt-6">
					Back to Pick startups
				</Button>
			</div>
		{:else}
			<section
				class="border-b lg:col-span-7 lg:border-r lg:border-b-0"
				aria-labelledby="about-title"
			>
				<h2 id="about-title" class="sr-only">About {s.name}</h2>
				{#if pageNote}
					<p class="border-b px-4 py-2 text-sm lg:px-8" role="status">{pageNote}</p>
				{/if}
				<dl class="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-3 border-b px-4 py-5 lg:px-8">
					<dt class="text-muted">Round</dt>
					<dd>{s.round ?? 'Unknown'}</dd>
					<dt class="text-muted">Amount</dt>
					<dd>{amountOf(s) ?? 'Not disclosed'}</dd>
					<dt class="text-muted">Funded</dt>
					<dd>{s.fundedAt ? formatDate(s.fundedAt) : 'Unknown'}</dd>
					<dt class="self-center text-muted">Website</dt>
					<dd>
						{#if s.domain}
							<a
								class="underline"
								href="https://{s.domain}"
								target="_blank"
								rel="noopener noreferrer"
							>
								{s.domain}<span class="sr-only"> (opens in a new tab)</span>
							</a>
						{:else}
							<form
								class="flex flex-wrap gap-2"
								onsubmit={(e) =>
									submit(
										e,
										'website',
										`/api/startups/${s.id}`,
										(f) => ({ action: 'set_website', website: field(f, 'website') }),
										'Website saved and the startup researched.'
									)}
							>
								<label class="sr-only" for="website">Website</label>
								<input
									id="website"
									name="website"
									class="field max-w-64"
									placeholder="acme.ai"
									required
									autocomplete="off"
								/>
								<Button type="submit" variant="outline" size="sm" disabled={busy !== null}>
									{busy === 'website' ? 'Researching…' : 'Add website'}
								</Button>
								<p class="basis-full text-sm text-muted">
									The article did not link a site that clearly matches {s.name}, so none was
									guessed.
								</p>
							</form>
						{/if}
					</dd>
					<dt class="text-muted">LinkedIn</dt>
					<dd>
						{#if s.linkedinUrl}
							<a class="underline" href={s.linkedinUrl} target="_blank" rel="noopener noreferrer">
								Company page<span class="sr-only"> (opens in a new tab)</span>
							</a>
						{:else}
							<span class="text-muted">Not linked from their site or the article</span>
						{/if}
					</dd>
					<dt class="text-muted">Source</dt>
					<dd>
						{#if s.sourceUrl}
							<a class="underline" href={s.sourceUrl} target="_blank" rel="noopener noreferrer">
								{s.sourceName}<span class="sr-only"> (opens in a new tab)</span>
							</a>
						{:else}
							{s.sourceName}
						{/if}
					</dd>
				</dl>

				<div class="border-b px-4 py-5 lg:px-8">
					<h3 class="label">Score</h3>
					<p class="mt-2 flex items-baseline gap-1.5">
						<span class="tnum text-3xl leading-none font-medium">{s.score}</span>
						<span class="text-muted">/ 100</span>
					</p>
					<ul class="mt-3 space-y-1">
						{#each s.reasons as r (r.text)}
							<li class={r.fits === null ? 'text-muted' : ''}>
								<span class="sr-only">
									{r.fits === null ? 'Unknown:' : r.fits ? 'Fits:' : 'Misses:'}
								</span>
								<span aria-hidden="true">{r.fits === null ? '?' : r.fits ? '✓' : '✕'}</span>
								{r.text.replace(/^Unknown: /, '')}
							</li>
						{/each}
					</ul>
				</div>

				<div class="px-4 py-5 lg:px-8">
					<div class="flex flex-wrap items-baseline justify-between gap-2">
						<h3 class="label">Facts</h3>
						{#if s.domain}
							<button
								type="button"
								class="text-sm font-medium underline"
								disabled={busy !== null}
								onclick={(e) => {
									e.preventDefault();
									void call(`/api/startups/${s.id}`, { action: 'research' })
										.then(() => (pageNote = 'Researched again.'))
										.catch((err: Error) => (pageNote = err.message))
										.finally(() => invalidateAll());
								}}
							>
								{s.researchedAt ? 'Research again' : 'Research now'}
							</button>
						{/if}
					</div>
					{#if s.lastError}<p class="mt-2 text-sm" role="alert">{s.lastError}</p>{/if}
					{#if detail.facts.length === 0}
						<p class="mt-2 text-muted">
							{s.researchedAt
								? 'No fact could be checked against its page.'
								: 'Not researched yet.'}
						</p>
					{:else}
						<ul class="mt-2 space-y-3">
							{#each detail.facts as f (f.id)}
								<li>
									<p>{f.text}</p>
									<a
										class="text-sm text-muted underline"
										href={f.sourceUrl}
										target="_blank"
										rel="noopener noreferrer"
									>
										{f.sourceName}<span class="sr-only"> (opens in a new tab)</span>
									</a>
								</li>
							{/each}
						</ul>
					{/if}
				</div>
			</section>

			<section class="lg:col-span-5" aria-labelledby="people-title">
				<div class="border-b px-4 py-4 lg:px-6">
					<h2 id="people-title" class="label">People</h2>
					<p class="mt-1 text-sm text-muted">
						Founders first. Emails stay hidden until you reveal one.
						{#if !kept}Keep the startup to reveal emails.{/if}
					</p>
					{#each data.budget as b (b.name)}
						<p class="mt-1 text-sm {b.warn ? 'font-medium' : 'text-muted'}">
							{b.text}{#if b.warn && !b.error}. Over 80% used.{/if}
							{#if b.error}<span class="block text-label">{b.error}</span>{/if}
						</p>
					{/each}
				</div>

				{#if detail.people.length === 0}
					<p class="border-b px-4 py-4 text-muted lg:px-6">
						No one is named on their site or in the article yet. Add a person below.
					</p>
				{/if}
				<ul>
					{#each detail.people as p (p.id)}
						<li class="grid gap-2 border-b px-4 py-4 lg:px-6">
							<div>
								<p class="font-medium">
									{p.name}{#if p.isFounder}<span class="ml-2 text-label font-normal text-muted">
											Founder
										</span>{/if}
								</p>
								<p class="text-sm text-muted">{p.role || 'Role not listed'}</p>
								<a
									class="text-sm underline"
									href={p.linkedinUrl ?? p.linkedinSearch}
									target="_blank"
									rel="noopener noreferrer"
								>
									{p.linkedinUrl ? 'LinkedIn' : 'Find on LinkedIn'}<span class="sr-only">
										(opens in a new tab)
									</span>
								</a>
							</div>

							{#if p.revealStatus === 'found' && p.email}
								<div class="flex flex-wrap items-center gap-2">
									<span class="font-medium break-all">{p.email}</span>
									<EmailTag verification={p.verification} />
									<span class="basis-full text-sm text-muted">From {p.emailSource}</span>
								</div>
							{:else if p.revealStatus === 'searching' || busy === `reveal-${p.id}`}
								<p class="text-sm" role="status">Searching…</p>
							{:else if p.revealStatus === 'not_found'}
								<p class="text-sm">No email found.</p>
							{/if}

							{#if confirmFor?.id === p.id}
								<div class="grid gap-2 text-sm" role="alert">
									<p>{confirmFor.message}</p>
									<div class="flex gap-2">
										<Button size="sm" variant="primary" onclick={() => reveal(p, true)}>
											Reveal anyway
										</Button>
										<Button size="sm" variant="quiet" onclick={() => (confirmFor = null)}>
											Cancel
										</Button>
									</div>
								</div>
							{/if}
							{#if notes[p.id] || p.revealError}
								<p class="text-sm" role="alert">{notes[p.id] || p.revealError}</p>
							{/if}

							<div class="flex flex-wrap gap-2">
								{#if p.draft}
									<a class="text-sm font-medium underline" href={resolve('/review')}>
										{p.draft.status === 'draft'
											? 'Draft waiting in Check emails'
											: `Already ${p.draft.status}`}
									</a>
								{:else if p.revealStatus === 'hidden' && confirmFor?.id !== p.id}
									<Button
										size="sm"
										variant="outline"
										disabled={!kept || busy !== null || !s.domain}
										onclick={() => reveal(p)}
									>
										Reveal email
									</Button>
								{:else if p.revealStatus === 'found'}
									<Button
										size="sm"
										variant="primary"
										disabled={busy !== null}
										onclick={() => draft(p, 'email')}
									>
										{busy === `draft-${p.id}` ? 'Writing…' : 'Write email'}
									</Button>
								{:else if p.revealStatus === 'not_found'}
									<Button
										size="sm"
										variant="outline"
										disabled={busy !== null}
										onclick={() => draft(p, 'linkedin')}
									>
										{busy === `draft-${p.id}` ? 'Writing…' : 'Write LinkedIn message'}
									</Button>
								{/if}
							</div>

							{#if p.revealStatus === 'not_found' && !p.draft}
								<form
									class="flex flex-wrap gap-2"
									onsubmit={(e) =>
										submit(
											e,
											`email-${p.id}`,
											`/api/contacts/${p.id}`,
											(f) => ({ action: 'set_email', email: field(f, 'email') }),
											`Saved ${p.name}'s email. It is shown as not verified.`
										)}
								>
									<label class="sr-only" for="email-{p.id}">Email for {p.name}</label>
									<input
										id="email-{p.id}"
										name="email"
										type="email"
										class="field max-w-64"
										placeholder="name@company.com"
										required
									/>
									<Button type="submit" size="sm" variant="quiet" disabled={busy !== null}>
										Add email myself
									</Button>
								</form>
							{/if}
						</li>
					{/each}
				</ul>

				<form
					class="grid gap-2 px-4 py-5 lg:px-6"
					onsubmit={(e) =>
						submit(
							e,
							'person',
							`/api/startups/${s.id}`,
							(f) => ({
								action: 'add_person',
								name: field(f, 'name'),
								role: field(f, 'role'),
								linkedinUrl: field(f, 'linkedinUrl')
							}),
							'Person added.'
						)}
				>
					<h3 class="font-medium">Add a person</h3>
					<label class="grid gap-1 text-sm">
						<span>Full name</span>
						<input name="name" class="field" required autocomplete="off" />
					</label>
					<label class="grid gap-1 text-sm">
						<span>Role</span>
						<input name="role" class="field" placeholder="Co-founder and CTO" autocomplete="off" />
					</label>
					<label class="grid gap-1 text-sm">
						<span>LinkedIn link (optional)</span>
						<input
							name="linkedinUrl"
							class="field"
							inputmode="url"
							placeholder="https://www.linkedin.com/in/…"
							autocomplete="off"
						/>
					</label>
					<div>
						<Button type="submit" variant="outline" size="sm" disabled={busy !== null}>
							{busy === 'person' ? 'Adding…' : 'Add person'}
						</Button>
					</div>
				</form>
			</section>
		{/if}
	</div>

	<p class="sr-only" role="status" aria-live="polite">{announcement}</p>
</div>

<style>
	.field {
		width: 100%;
		min-height: 36px;
		padding-inline: 10px;
		border: 1px solid var(--color-line-strong);
		border-radius: var(--radius-panel);
		background: var(--color-sheet);
		color: var(--color-ink);
	}
	.field:focus-visible {
		outline: 2px solid var(--color-ink);
		outline-offset: 2px;
	}
</style>
