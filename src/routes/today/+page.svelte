<script lang="ts">
	import '#lib/components/landing/landing.css';
	import { onDestroy, tick } from 'svelte';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import AddStartup from '#lib/components/today/AddStartup.svelte';
	import StartupFocus from '#lib/components/today/StartupFocus.svelte';
	import StartupList from '#lib/components/today/StartupList.svelte';
	import { keyToAction, nextUndecided, stepThrough } from '#lib/today.js';
	import { useNavCount } from '#lib/nav-count.svelte.js';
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
	// Your startups never depend on the date: a startup kept yesterday still shows today.
	const saved = $derived(isEmptyPreview ? [] : data.saved);
	const skipped = $derived(isEmptyPreview ? [] : data.skipped);
	const hasStartups = $derived(all.length > 0);
	const draftsWaiting = $derived(page.data.nav?.draftsWaiting ?? 0);

	let pickedId = $state<string | null>(null);
	// Falls back to the first undecided startup when nothing valid is picked.
	const selected = $derived(undecided.find((s) => s.id === pickedId) ?? undecided[0] ?? null);
	const others = $derived(undecided.filter((s) => s.id !== selected?.id));

	// The nav pill shows this page's own count, so the two always match.
	const navCount = useNavCount();
	$effect(() => {
		if (!navCount) return;
		// Loading and error show no list, so the nav keeps the server's count; empty shows 0.
		navCount.toCheck =
			data.preview === 'loading' || data.preview === 'error' ? null : undecided.length;
		return () => {
			navCount.toCheck = null;
		};
	});

	// After the next step: drafts waiting, else the saved startup closest to sending without a draft.
	const nextKept = $derived(saved.find((s) => s.status === 'kept') ?? null);

	// -1 when Skip sends the clipping away to the left, 0 to just fade (picking, Undo).
	let exitDir = $state<-1 | 0>(0);
	// Set while the KEPT stamp lands and the startup page opens.
	let keepingId = $state<string | null>(null);

	const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

	function exit(node: Element, { dir }: { dir: number }) {
		// The leaving panel must not keep the heading id or take focus while it slides out.
		node.querySelector('#focus-name')?.removeAttribute('id');
		node.setAttribute('inert', '');
		if (dir !== 0) node.classList.add('skipping');
		return {
			duration: dir === 0 || reducedMotion() ? 0 : 250,
			// The pencil line draws first (about 120ms), then the clipping slides away.
			css: (_t: number, u: number) => {
				const k = Math.max(0, (u - 0.45) / 0.55);
				return `transform: translateX(${k * k * dir * 60}%) rotate(${k * dir * 4}deg); opacity: ${1 - k}`;
			}
		};
	}
	// Svelte can revive a panel that is still leaving (Undo mid-slide), so entering undoes exit's changes.
	function enter(node: Element) {
		node.removeAttribute('inert');
		node.classList.remove('skipping');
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

	function skip() {
		if (!selected || keepingId) return;
		const id = selected.id;
		exitDir = -1;
		local[id] = 'skipped';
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
		announcement = next
			? `Skipped ${nameOf(id)}. Now showing ${nameOf(next)}.`
			: `Skipped ${nameOf(id)}. All startups checked.`;
		save(id, 'skip', () => {
			local[id] = null;
			history = history.filter((x) => x !== id);
		});
	}

	/** Keep lands the KEPT stamp, saves, then opens the startup page: the next step. */
	async function keep() {
		if (!selected || keepingId) return;
		const id = selected.id;
		keepingId = id;
		problem = '';
		announcement = `Kept ${nameOf(id)}. Opening its page.`;
		const [err] = await Promise.all([
			post(id, { action: 'keep' }).catch(() => 'Could not save. Check that the app is running.'),
			new Promise((r) => setTimeout(r, reducedMotion() ? 0 : 250))
		]);
		if (err) {
			keepingId = null;
			problem = err;
			announcement = err;
			return;
		}
		await goto(resolve('/startups/[id]', { id }));
		keepingId = null;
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

	async function listAction(id: string, action: 'remove' | 'bring_back'): Promise<string | null> {
		problem = '';
		try {
			return await post(id, { action });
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
		if (data.preview || addOpen || keepingId) return;
		// bits-ui dialogs mark themselves open.
		const dialogOpen = document.querySelector('[role="dialog"][data-state="open"]') !== null;
		const action = keyToAction(e, dialogOpen);
		if (!action) return;
		if (action === 'next' || action === 'prev') {
			if (!selected) return;
			e.preventDefault();
			move(action === 'next' ? 1 : -1);
		} else if (action === 'keep') void keep();
		else if (action === 'skip') skip();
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
	const leftToday = $derived(undecided.length);
</script>

<svelte:head><title>Pick startups | Rizzume</title></svelte:head>
<svelte:window {onkeydown} />

<div class="flex flex-1 flex-col pb-40 lg:pb-16">
	<div class="mx-auto w-full max-w-app px-4 pt-6 lg:px-8 lg:pt-10">
		<div class="flex flex-wrap items-center gap-x-4 gap-y-3">
			{#if hasStartups && !data.preview}
				<p class="count-tag">
					<span class="tnum font-medium">{leftToday}</span> left today
				</p>
			{/if}
			{#if data.preview !== 'loading' && data.preview !== 'error'}
				<p
					class="order-last basis-full text-sm text-muted lg:order-none lg:ml-auto lg:basis-auto lg:text-right"
					aria-live="polite"
				>
					{#if finding || discovery?.checking}
						Checking today’s funding news…
					{:else if discovery?.lastCheckedAt}
						Last checked {formatDateTime(discovery.lastCheckedAt)}
					{:else}
						Feeds not checked yet
					{/if}
					{#if discovery && discovery.total > 0 && (discovery.working || discovery.checked < discovery.total)}<span>
							. <span class="tnum">{discovery.checked}</span> of
							<span class="tnum">{discovery.total}</span> articles read{discovery.working
								? ''
								: ', paused'}{#if discovery.waiting}. {discovery.waiting}{/if}
						</span>{/if}{#if discovery?.researching}<span>. Reading their websites…</span>{/if}
				</p>
				<div class="flex flex-wrap items-center gap-2 max-lg:ml-auto">
					<Button variant="outline" size="sm" onclick={findNew} disabled={finding}>
						{finding ? 'Checking…' : 'Find new startups'}
					</Button>
					<Button
						variant="outline"
						size="sm"
						aria-label="Add a startup"
						onclick={() => (addOpen = true)}
					>
						Add
					</Button>
				</div>
			{/if}
		</div>

		<h1 class="section-head mt-4 lg:mt-6">Would you work here?</h1>

		{#if findNote || discovery?.error || discovery?.stopped}
			<p class="mt-3 max-w-[60ch] text-sm" role="status">
				{findNote || discovery?.stopped || `The last check failed: ${discovery?.error ?? ''}`}
			</p>
		{/if}

		<div class="mt-8 grid gap-14 lg:mt-10 lg:grid-cols-12 lg:gap-8">
			{#if data.preview === 'loading'}
				<div class="lg:col-span-8" aria-busy="true">
					<p class="sr-only" role="status">Loading startups</p>
					<div class="max-w-[45rem] space-y-4 bg-newsprint p-8" aria-hidden="true">
						<div class="h-4 w-40 rounded-panel bg-sand"></div>
						<div class="h-10 w-3/4 rounded-panel bg-sand"></div>
						<div class="h-10 w-1/2 rounded-panel bg-sand"></div>
						<div class="h-16 w-2/3 rounded-panel bg-sand"></div>
					</div>
				</div>
			{:else if data.preview === 'error'}
				<div class="lg:col-span-8" role="alert">
					<h2 class="heading-panel">Today’s startups did not load</h2>
					<p class="mt-3 max-w-[52ch] text-lg">
						The database did not answer. Start it with docker compose up -d, then try again. Your
						earlier Keep and Skip choices are safe.
					</p>
					<Button href={resolve('/today')} variant="primary" class="mt-6">Try again</Button>
				</div>
			{:else}
				<section class="min-w-0 lg:col-span-8" aria-label="Startup on your desk">
					{#if selected}
						<!-- One grid cell, so the leaving clipping and the next one stack instead of pushing. -->
						<div class="grid">
							{#key selected.id}
								<div class="min-w-0 [grid-area:1/1]" in:enter out:exit={{ dir: exitDir }}>
									<StartupFocus startup={selected} kept={keepingId === selected.id} />
								</div>
							{/key}
						</div>
					{:else}
						<div class="max-w-[40rem]">
							<h2 class="heading-panel">
								{saved.length > 0
									? 'Nothing new today.'
									: hasStartups
										? 'All checked for today.'
										: 'No new startups yet.'}
							</h2>
							{#if saved.length > 0}
								<p class="mt-3 text-lg">
									You have <span class="tnum">{saved.length}</span> saved {saved.length === 1
										? 'startup'
										: 'startups'}.
								</p>
							{/if}
							{#if draftsWaiting > 0}
								<p class="mt-3 text-lg">Next, check the emails that are waiting for you.</p>
								<Button href={resolve('/review')} variant="primary" class="mt-6">
									Check emails <span class="tnum">({draftsWaiting})</span>
								</Button>
							{:else if nextKept}
								<p class="mt-3 text-lg">Next, carry on with {nextKept.name}.</p>
								<Button
									href={resolve('/startups/[id]', { id: nextKept.id })}
									variant="primary"
									class="mt-6"
								>
									Open {nextKept.name}
								</Button>
							{:else}
								<p class="mt-3 text-lg">Find some in today’s funding news.</p>
								<Button variant="primary" class="mt-6" onclick={findNew} disabled={finding}>
									{finding ? 'Checking…' : 'Find new startups'}
								</Button>
							{/if}
						</div>
					{/if}

					{#if hasStartups && (selected || lastId)}
						<!-- Fixed above the step bar on small screens (the page pads for it); on desktop it sticks to the bottom edge, so Skip and Keep stay on the first screen at 1024 x 768. -->
						<div
							class="fixed inset-x-0 bottom-[calc(var(--app-bar)+env(safe-area-inset-bottom))] z-30 border-t bg-paper lg:sticky lg:mt-4 lg:max-w-[45rem] lg:border-t-0 lg:py-3"
						>
							<div class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 lg:px-0 lg:py-0">
								<p class="min-w-0 basis-full text-sm lg:order-last" aria-hidden="true">
									{lastMessage}
								</p>
								<div class="flex w-full items-center gap-2">
									<Button
										variant="quiet"
										class="-ml-4"
										onclick={undo}
										disabled={!lastId || keepingId !== null}
									>
										Undo <span class="kbd max-lg:hidden">U</span>
									</Button>
									{#if selected}
										<Button
											variant="outline"
											class="ml-auto min-w-24"
											onclick={skip}
											disabled={keepingId !== null}
										>
											Skip <span class="kbd max-lg:hidden">S</span>
										</Button>
										<Button
											variant="primary"
											class="min-w-28"
											onclick={keep}
											disabled={keepingId !== null}
										>
											Keep <span class="kbd max-lg:hidden">K</span>
										</Button>
									{/if}
								</div>
							</div>
						</div>
					{/if}
				</section>

				<aside class="min-w-0 lg:col-span-4" aria-label="Your startups">
					<StartupList
						next={others}
						{saved}
						{skipped}
						onremove={(id: string) => listAction(id, 'remove')}
						onbringback={(id: string) => listAction(id, 'bring_back')}
						onselect={(id: string) => {
							exitDir = 0;
							pickedId = id;
						}}
						onaddfact={addFact}
					/>
				</aside>
			{/if}
		</div>
	</div>

	<p class="sr-only" role="status" aria-live="polite">{announcement}</p>
</div>

<AddStartup bind:open={addOpen} onadded={(id: string) => (pickedId = id)} />

<style>
	.count-tag {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		height: 1.75rem;
		padding-inline: 0.75rem;
		border: 1px solid var(--color-line-strong);
		border-radius: 999px;
		font-size: var(--text-sm);
	}
</style>
