<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import EmptyShapes from '#lib/components/EmptyShapes.svelte';
	import PageHead from '#lib/components/PageHead.svelte';
	import AddStartup from '#lib/components/today/AddStartup.svelte';
	import StartupFocus from '#lib/components/today/StartupFocus.svelte';
	import StartupList from '#lib/components/today/StartupList.svelte';
	import { keyToAction, nextUndecided, stepThrough, tally } from '#lib/today.js';
	import { formatDateTime } from '#lib/format.js';
	import type { Decision, PastedFact, Startup } from '#lib/types/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Decisions made on this screen show at once; the server copy catches up after each save.
	let local = $state<Record<string, Decision | null>>({});
	let history = $state<string[]>([]);
	let addOpen = $state(false);
	let problem = $state('');

	const serverDecision = (s: Startup): Decision | null =>
		s.status === 'new' ? null : s.status === 'skipped' ? 'skipped' : 'kept';
	const decisionOf = (s: Startup): Decision | null =>
		s.id in local ? local[s.id] : serverDecision(s);

	const isEmptyPreview = $derived(data.preview === 'empty');
	const all = $derived(isEmptyPreview ? [] : data.startups);
	const undecided = $derived(all.filter((s) => decisionOf(s) === null));
	// Latest last, so Undo walks back one at a time, also after a reload.
	const decided = $derived([
		...all
			.filter((s) => !history.includes(s.id) && decisionOf(s) !== null)
			.sort((a, b) => (a.decidedAt ?? '').localeCompare(b.decidedAt ?? '')),
		...history
			.map((id) => all.find((s) => s.id === id))
			.filter((s): s is Startup => s !== undefined && decisionOf(s) !== null)
	]);
	const decisions = $derived(
		Object.fromEntries(decided.map((s) => [s.id, decisionOf(s) as Decision]))
	);
	const counts = $derived(tally(decisions));
	const hasStartups = $derived(all.length > 0);
	const draftsWaiting = $derived(page.data.nav?.draftsWaiting ?? 0);

	let pickedId = $state<string | null>(null);
	// Falls back to the first undecided startup when nothing valid is picked.
	const selected = $derived(undecided.find((s) => s.id === pickedId) ?? undecided[0] ?? null);

	// Which way the panel leaves: 1 for Keep (right), -1 for Skip (left), 0 to just fade.
	let exitDir = $state<1 | -1 | 0>(0);

	const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

	function exit(node: Element, { dir }: { dir: number }) {
		// The leaving panel must not keep the heading id or take focus while it slides out.
		node.querySelector('#focus-name')?.removeAttribute('id');
		node.setAttribute('inert', '');
		return {
			duration: dir === 0 || reducedMotion() ? 0 : 250,
			easing: (t: number) => t * t,
			css: (t: number, u: number) => `transform: translateX(${u * dir * 60}%); opacity: ${t}`
		};
	}
	// Svelte can revive a panel that is still leaving (Undo mid-slide), so entering undoes exit's changes.
	function enter(node: Element) {
		node.removeAttribute('inert');
		node.querySelector('h2')?.setAttribute('id', 'focus-name');
		const still = exitDir === 0 || reducedMotion();
		return {
			delay: still ? 0 : 250,
			duration: reducedMotion() ? 0 : 150,
			css: (t: number) => `opacity: ${t}`
		};
	}
	let announcement = $state('');

	const nameOf = (id: string) => all.find((s) => s.id === id)?.name ?? '';

	async function post(id: string, body: Record<string, unknown>): Promise<string | null> {
		const res = await fetch(`/api/startups/${id}`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		const out = (await res.json().catch(() => null)) as { message?: string } | null;
		return res.ok ? null : (out?.message ?? 'Could not save. Check that the database is running.');
	}

	/** Saves in the background; a failure puts the startup back and says why. */
	function save(id: string, action: 'keep' | 'skip' | 'undo', revert: () => void) {
		problem = '';
		post(id, { action })
			.then((err) => {
				if (err) throw new Error(err);
			})
			.catch((e: unknown) => {
				revert();
				problem = e instanceof Error ? e.message : 'Could not save.';
				announcement = problem;
			})
			.finally(async () => {
				await invalidateAll();
				delete local[id];
			});
	}

	let finding = $state(false);
	let findNote = $state('');

	const discovery = $derived(data.discovery);
	const busy = $derived(
		Boolean(discovery?.checking || discovery?.working || discovery?.researching)
	);
	// While the queue works, reload every few seconds so startups appear as they are found.
	let poll: ReturnType<typeof setInterval> | undefined;
	$effect(() => {
		if (busy && !poll) poll = setInterval(() => void invalidateAll(), 4000);
		else if (!busy && poll) {
			clearInterval(poll);
			poll = undefined;
		}
	});
	onDestroy(() => clearInterval(poll));

	/** "Find new startups": reads the feeds now; the AI checks the articles in the background. */
	async function findNew() {
		if (finding) return;
		finding = true;
		findNote = '';
		announcement = 'Checking the funding feeds.';
		try {
			const res = await fetch('/api/discover', { method: 'POST' });
			const out = (await res.json().catch(() => null)) as {
				message?: string;
				headlines?: number;
				queued?: number;
				feeds?: { name: string; ok: boolean; error?: string }[];
			} | null;
			if (!res.ok) throw new Error(out?.message ?? 'The check failed.');
			const failed = (out?.feeds ?? []).filter((f) => !f.ok).map((f) => `${f.name} (${f.error})`);
			findNote = [
				`${out?.headlines ?? 0} funding headlines, ${out?.queued ?? 0} new to check. Startups appear here as they are found.`,
				failed.length ? `Skipped: ${failed.join(', ')}.` : ''
			]
				.filter(Boolean)
				.join(' ');
		} catch (e) {
			findNote = e instanceof Error ? e.message : 'The check failed.';
		} finally {
			finding = false;
			announcement = findNote;
			await invalidateAll();
		}
	}

	function decide(decision: Decision) {
		if (!selected) return;
		const id = selected.id;
		exitDir = decision === 'kept' ? 1 : -1;
		local[id] = decision;
		history.push(id);
		const next = nextUndecided(
			all.map((s) => s.id),
			(x) => {
				const s = all.find((t) => t.id === x);
				return !s || decisionOf(s) !== null;
			},
			id
		);
		pickedId = next;
		const done =
			decision === 'kept'
				? `Kept ${nameOf(id)}. Choose a person on its page.`
				: `Skipped ${nameOf(id)}.`;
		announcement = next ? `${done} Now showing ${nameOf(next)}.` : `${done} All startups checked.`;
		save(id, decision === 'kept' ? 'keep' : 'skip', () => {
			local[id] = null;
			history = history.filter((x) => x !== id);
		});
	}

	async function undo() {
		const last = decided.at(-1);
		if (!last) return;
		const id = last.id;
		const was = decisionOf(last);
		local[id] = null;
		history = history.filter((x) => x !== id);
		exitDir = 0;
		pickedId = id;
		announcement = `Undone. ${nameOf(id)} is back in focus.`;
		save(id, 'undo', () => {
			local[id] = was;
			history.push(id);
		});
		await tick();
		// By id, not a bound ref: a revived panel (Undo mid-slide) keeps a stale binding.
		document.getElementById('focus-name')?.focus();
	}

	async function addFact(id: string, fact: PastedFact): Promise<string | null> {
		problem = '';
		try {
			return await post(id, { action: 'add_fact', ...fact });
		} catch {
			return 'Could not save. Check that the app is running.';
		} finally {
			await invalidateAll();
		}
	}

	function move(dir: 1 | -1) {
		exitDir = 0;
		pickedId = stepThrough(
			undecided.map((s) => s.id),
			selected?.id ?? null,
			dir
		);
	}

	function onkeydown(e: KeyboardEvent) {
		if (data.preview || addOpen) return;
		// bits-ui dialogs mark themselves open.
		const dialogOpen = document.querySelector('[role="dialog"][data-state="open"]') !== null;
		const action = keyToAction(e, dialogOpen);
		if (!action) return;
		if (action === 'next' || action === 'prev') {
			if (!selected) return;
			e.preventDefault();
			move(action === 'next' ? 1 : -1);
		} else if (action === 'keep') decide('kept');
		else if (action === 'skip') decide('skipped');
		else void undo();
	}

	const lastId = $derived(decided.at(-1)?.id ?? null);
	const lastMessage = $derived(
		problem ||
			(lastId
				? decisions[lastId] === 'kept'
					? `Kept ${nameOf(lastId)}.`
					: `Skipped ${nameOf(lastId)}.`
				: '')
	);
</script>

<svelte:head><title>Pick startups | Rizzume</title></svelte:head>
<svelte:window {onkeydown} />

<div class="flex flex-1 flex-col pb-36 lg:pb-0">
	<PageHead
		title="Pick startups"
		line={data.preview === 'loading' || data.preview === 'error' || undecided.length > 0
			? 'Keep the ones you’d want to work at.'
			: hasStartups
				? 'All checked for today.'
				: 'Nothing new today.'}
	>
		<div class="flex flex-wrap items-center gap-x-5 gap-y-2">
			{#if hasStartups && !data.preview}
				<div class="flex gap-5 text-sm text-muted">
					<p><span class="tnum font-medium text-ink">{undecided.length}</span> to check</p>
					<p><span class="tnum font-medium text-ink">{counts.kept}</span> kept</p>
					<p><span class="tnum font-medium text-ink">{counts.skipped}</span> skipped</p>
				</div>
			{/if}
			{#if data.preview !== 'loading' && data.preview !== 'error'}
				<p class="text-sm text-muted" aria-live="polite">
					{#if finding || discovery?.checking}
						Checking the feeds…
					{:else if discovery?.lastCheckedAt}
						Last checked {formatDateTime(discovery.lastCheckedAt)}
					{:else}
						Feeds not checked yet
					{/if}
					{#if discovery && discovery.total > 0 && (discovery.working || discovery.checked < discovery.total)}<span
							class="block"
						>
							<span class="tnum">{discovery.checked}</span> of
							<span class="tnum">{discovery.total}</span> checked{discovery.working
								? ''
								: ', paused'}{#if discovery.waiting}. {discovery.waiting}{/if}
						</span>{/if}
					{#if discovery?.researching}<span class="block">Researching the best ones…</span>{/if}
				</p>
				<Button variant="outline" size="sm" onclick={findNew} disabled={finding}>
					{finding ? 'Checking…' : 'Find new startups'}
				</Button>
				<Button variant="outline" size="sm" onclick={() => (addOpen = true)}>Add a startup</Button>
			{/if}
		</div>
	</PageHead>

	{#if findNote || discovery?.error || discovery?.stopped}
		<p class="mx-auto w-full max-w-app border-x border-b px-4 py-2 text-sm lg:px-8" role="status">
			{findNote || discovery?.stopped || `The last feed check failed: ${discovery?.error ?? ''}`}
		</p>
	{/if}

	<!-- Work band -->
	<div class="flex flex-1 flex-col">
		<div class="relative mx-auto grid w-full max-w-app flex-1 border-x lg:grid-cols-12">
			{#if data.preview === 'loading'}
				<div class="lg:col-span-8 lg:border-r" aria-busy="true">
					<p class="sr-only" role="status">Loading startups</p>
					<div
						class="space-y-4 bg-sand px-4 pt-10 pb-40 lg:h-[clamp(300px,calc(100dvh-430px),520px)] lg:px-8"
						aria-hidden="true"
					>
						<div class="h-14 w-3/4 rounded-panel bg-paper"></div>
						<div class="h-5 w-1/2 rounded-panel bg-paper"></div>
						<div class="h-8 w-1/3 rounded-panel bg-paper"></div>
					</div>
					<div class="flex gap-8 border-b px-4 py-5 lg:px-8" aria-hidden="true">
						<div class="h-14 w-24 rounded-panel bg-sand"></div>
						<div class="h-20 flex-1 rounded-panel bg-sand"></div>
					</div>
				</div>
				<div class="border-t lg:col-span-4 lg:border-t-0" aria-hidden="true">
					{#each [0, 1, 2, 3] as i (i)}
						<div class="border-b px-4 py-5 lg:px-6">
							<div class="h-5 w-2/3 rounded-panel bg-sand"></div>
						</div>
					{/each}
				</div>
			{:else if data.preview === 'error'}
				<div class="px-4 py-12 lg:col-span-8 lg:border-r lg:px-8" role="alert">
					<h2 class="heading-panel min-w-0 break-words">Today’s startups did not load</h2>
					<p class="mt-3 max-w-[52ch] text-lg">
						The database did not answer. Start it with docker compose up -d, then try again. Your
						earlier Keep and Skip choices are safe.
					</p>
					<Button href={resolve('/today')} variant="outline" class="mt-6">Try again</Button>
				</div>
			{:else}
				<section class="lg:col-span-8 lg:border-r" aria-label="Startup in focus">
					{#if selected}
						<!-- One grid cell, so the leaving panel and the next one stack instead of pushing. -->
						<div class="grid overflow-x-clip">
							{#key selected.id}
								<div class="[grid-area:1/1]" in:enter out:exit={{ dir: exitDir }}>
									<StartupFocus startup={selected} />
								</div>
							{/key}
						</div>
					{:else}
						<div class="px-4 py-12 lg:px-8">
							<EmptyShapes class="mb-8" />
							{#if hasStartups}
								<h2 class="heading-panel min-w-0 break-words">
									<span class="tnum">{counts.kept}</span> kept,
									<span class="tnum">{counts.skipped}</span> skipped.
								</h2>
								<p class="mt-3 max-w-[52ch] text-lg">
									Open a kept startup to choose a person and reveal their email.
								</p>
							{:else}
								<h2 class="heading-panel min-w-0 break-words">No new startups yet.</h2>
								<p class="mt-3 max-w-[52ch] text-lg">
									Find new startups from the funding feeds, or paste a startup’s website.
								</p>
							{/if}
							<div class="mt-6 flex flex-wrap gap-2">
								{#if draftsWaiting > 0}
									<Button href={resolve('/review')} variant="primary">
										Check emails <span class="tnum">({draftsWaiting})</span>
									</Button>
								{/if}
								<Button
									variant={draftsWaiting > 0 ? 'outline' : 'primary'}
									onclick={findNew}
									disabled={finding}
								>
									{finding ? 'Checking…' : 'Find new startups'}
								</Button>
							</div>
						</div>
					{/if}

					{#if hasStartups && (selected || lastId)}
						<!-- Fixed above the step bar on small screens (the page pads for it); in flow on desktop. -->
						<div
							class="fixed inset-x-0 bottom-[calc(var(--app-bar)+env(safe-area-inset-bottom))] z-30 border-t bg-paper lg:static"
						>
							<div class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:px-8 lg:py-4">
								<p class="min-w-0 flex-1 basis-full text-sm sm:basis-0" aria-hidden="true">
									{lastMessage}
								</p>
								<div class="flex w-full items-center gap-2 sm:w-auto">
									<Button variant="quiet" onclick={undo} disabled={!lastId} class="mr-auto sm:mr-2">
										Undo <span class="kbd max-lg:hidden">U</span>
									</Button>
									{#if selected}
										<Button variant="outline" onclick={() => decide('skipped')}>
											Skip <span class="kbd max-lg:hidden">S</span>
										</Button>
										<Button variant="primary" onclick={() => decide('kept')}>
											Keep <span class="kbd max-lg:hidden">K</span>
										</Button>
									{/if}
								</div>
							</div>
						</div>
					{/if}
				</section>

				{#if hasStartups}
					<aside class="border-t lg:col-span-4 lg:border-t-0" aria-label="Startups to check">
						<StartupList
							{undecided}
							{decided}
							{decisions}
							selectedId={selected?.id ?? null}
							onselect={(id: string) => (pickedId = id)}
							onaddfact={addFact}
						/>
					</aside>
				{/if}
			{/if}
			<span class="grid-dot top-0 left-2/3 max-lg:hidden" aria-hidden="true"></span>
		</div>
	</div>

	<p class="sr-only" role="status" aria-live="polite">{announcement}</p>
</div>

<AddStartup bind:open={addOpen} onadded={(id: string) => (pickedId = id)} />
