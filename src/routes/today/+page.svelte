<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import EmptyShapes from '#lib/components/EmptyShapes.svelte';
	import StartupFocus from '#lib/components/today/StartupFocus.svelte';
	import StartupList from '#lib/components/today/StartupList.svelte';
	import { app } from '#lib/state/app.svelte.js';
	import { keyToAction, stepThrough } from '#lib/today.js';
	import type { Decision } from '#lib/types/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const isEmptyPreview = $derived(data.preview === 'empty');
	const undecided = $derived(isEmptyPreview ? [] : app.undecided);
	const decided = $derived(isEmptyPreview ? [] : app.decided);
	const hasStartups = $derived(!isEmptyPreview && app.newStartups.length > 0);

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

	const nameOf = (id: string) => app.newStartups.find((s) => s.id === id)?.name ?? '';

	function decide(decision: Decision) {
		if (!selected) return;
		const id = selected.id;
		exitDir = decision === 'kept' ? 1 : -1;
		const next = app.decide(id, decision);
		pickedId = next;
		const done =
			decision === 'kept' ? `Kept ${nameOf(id)}, waiting for research.` : `Skipped ${nameOf(id)}.`;
		announcement = next ? `${done} Now showing ${nameOf(next)}.` : `${done} All startups checked.`;
	}

	async function undo() {
		const id = app.undo();
		if (!id) return;
		exitDir = 0;
		pickedId = id;
		announcement = `Undone. ${nameOf(id)} is back in focus.`;
		await tick();
		// By id, not a bound ref: a revived panel (Undo mid-slide) keeps a stale binding.
		document.getElementById('focus-name')?.focus();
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
		if (data.preview) return;
		// bits-ui dialogs mark themselves open; none exist on Today yet, but Review will add one.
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

	const lastId = $derived(app.lastDecided);
	const lastMessage = $derived(
		lastId
			? app.decisions[lastId] === 'kept'
				? `Kept ${nameOf(lastId)}, waiting for research.`
				: `Skipped ${nameOf(lastId)}.`
			: ''
	);
</script>

<svelte:head><title>Today | Rizzume</title></svelte:head>
<svelte:window {onkeydown} />

<div class="flex flex-1 flex-col pb-36 lg:pb-0">
	<!-- Header: one slim row, so the startup is the hero -->
	<section class="border-b" aria-labelledby="today-heading">
		<div
			class="mx-auto flex min-h-12 w-full max-w-app flex-wrap items-center gap-x-6 gap-y-1 border-x px-4 py-2.5 lg:px-8"
		>
			{#if data.preview === 'loading'}
				<div class="h-5 w-40 rounded-panel bg-sand" aria-hidden="true"></div>
				<h1 id="today-heading" class="sr-only">Loading today’s startups</h1>
			{:else}
				<h1 id="today-heading" class="min-w-0 text-md font-medium break-words">
					{#if data.preview === 'error'}
						Today
					{:else if undecided.length > 0}
						<!-- Reads "5 new startups to check"; shows "5 to check" to keep the row slim. -->
						<span class="tnum">{undecided.length}</span>
						<span class="sr-only">{undecided.length === 1 ? 'new startup' : 'new startups'}</span>
						to check
					{:else if hasStartups}
						All checked for today
					{:else}
						Nothing new today
					{/if}
				</h1>
				{#if hasStartups && data.preview !== 'error'}
					<p class="text-sm text-muted">
						<span class="tnum font-medium text-ink">{app.counts.kept}</span> kept
					</p>
					<p class="text-sm text-muted">
						<span class="tnum font-medium text-ink">{app.counts.skipped}</span> skipped
					</p>
				{/if}
			{/if}
		</div>
	</section>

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
						The funding feeds did not answer in time. Your earlier Keep and Skip choices are safe.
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
									<span class="tnum">{app.counts.kept}</span> kept,
									<span class="tnum">{app.counts.skipped}</span> skipped.
								</h2>
								<p class="mt-3 max-w-[52ch] text-lg">
									Kept startups wait for research before a draft is written.
								</p>
							{:else}
								<h2 class="heading-panel min-w-0 break-words">No new startups yet.</h2>
								<p class="mt-3 max-w-[52ch] text-lg">
									Nothing to keep or skip right now. Drafts from earlier may be waiting.
								</p>
							{/if}
							<Button href={resolve('/review')} variant="primary" class="mt-6">
								Go to Review <span class="tnum">({app.draftsWaiting})</span>
							</Button>
						</div>
					{/if}

					{#if hasStartups && (selected || lastId)}
						<!-- Fixed on small screens (the page pads for it); in flow on desktop so it never covers content. -->
						<div
							class="fixed inset-x-0 bottom-0 z-30 border-t bg-paper pb-[env(safe-area-inset-bottom)] lg:static"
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
							decisions={app.decisions}
							selectedId={selected?.id ?? null}
							onselect={(id: string) => (pickedId = id)}
						/>
					</aside>
				{/if}
			{/if}
			<span class="grid-dot top-0 left-2/3 max-lg:hidden" aria-hidden="true"></span>
		</div>
	</div>

	<p class="sr-only" role="status" aria-live="polite">{announcement}</p>
</div>
