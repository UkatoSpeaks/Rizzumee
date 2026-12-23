<script lang="ts">
	import '#lib/components/landing/landing.css';
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import StartupClip from '#lib/components/startup/StartupClip.svelte';
	import LinkedinLink from '#lib/components/startup/LinkedinLink.svelte';
	import ChoosePerson from '#lib/components/startup/ChoosePerson.svelte';
	import ChooseRole from '#lib/components/startup/ChooseRole.svelte';
	import GetEmail from '#lib/components/startup/GetEmail.svelte';
	import WebsiteFix from '#lib/components/today/WebsiteFix.svelte';
	import { amountOf, formatDate } from '#lib/format.js';
	import { errorText, post } from '#lib/post.js';
	import {
		currentStep,
		isStep,
		linkedinCompanySearch,
		openStep,
		STEPS,
		weakMatch,
		type StepId
	} from '#lib/steps.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const detail = $derived(data.detail);
	const s = $derived(detail?.startup ?? null);
	const people = $derived(detail?.people ?? []);
	const chosen = $derived(people.find((p) => p.id === s?.chosenContactId) ?? null);
	// A chosen person who was since removed counts as not chosen.
	const current = $derived(
		s ? currentStep({ ...s, chosenContactId: chosen ? chosen.id : null }) : 'website'
	);
	const asked = page.url.searchParams.get('step');
	/** "Change" on a finished step, or ?step= from Pick startups' "Next:" links. */
	let reopened = $state<StepId | null>(isStep(asked) ? asked : null);
	const open = $derived(openStep(reopened, current));
	const stepIndex = (id: StepId) => STEPS.findIndex((x) => x.id === id);
	const weak = $derived(s ? weakMatch(s) : null);
	const lowCredits = $derived.by(() => {
		const low = data.budget.find((b) => b.warn && !b.error);
		return low ? `${low.text}. Over 80% used.` : null;
	});

	let busy = $state<'keep' | 'skip' | 'research' | null>(null);
	let note = $state('');

	async function decide(action: 'keep' | 'skip') {
		if (!s) return;
		busy = action;
		note = '';
		try {
			await post(`/api/startups/${s.id}`, { action });
			if (action === 'skip') return goto(resolve('/today'));
			await invalidateAll();
		} catch (e) {
			note = errorText(e, 'Not saved.');
		} finally {
			busy = null;
		}
	}

	/** "Skip it" after Keep: undo the Keep (unsent drafts go with it), then skip. */
	async function skipKept() {
		if (!s) return;
		busy = 'skip';
		note = '';
		try {
			await post(`/api/startups/${s.id}`, { action: 'undo' });
			await post(`/api/startups/${s.id}`, { action: 'skip' });
			await goto(resolve('/today'));
		} catch (e) {
			note = errorText(e, 'Not skipped.');
			await invalidateAll();
		} finally {
			busy = null;
		}
	}

	async function readAgain() {
		if (!s) return;
		busy = 'research';
		note = '';
		try {
			await post(`/api/startups/${s.id}`, { action: 'research' });
			note = 'Read their site again.';
		} catch (e) {
			note = errorText(e, 'Their site could not be read.');
		} finally {
			busy = null;
			await invalidateAll();
		}
	}

	function summary(id: StepId): string {
		if (!s) return '';
		if (id === 'website') return s.domain ?? '';
		if (id === 'person')
			return chosen ? `${chosen.name}${chosen.role ? `, ${chosen.role}` : ''}` : '';
		if (id === 'role') return s.pitchRole ?? '';
		return '';
	}
</script>

<svelte:head><title>{s ? `Write to ${s.name}` : 'Startup'} | Rizzume</title></svelte:head>

<!-- eslint-disable svelte/no-navigation-without-resolve -- the plain href links on this page are external (site, sources); app links use resolve() -->

<div class="flex flex-1 flex-col pb-24 lg:pb-16">
	<div class="mx-auto w-full max-w-app px-4 pt-6 lg:px-8 lg:pt-10">
		{#if data.loadError || !s || !detail}
			<div class="max-w-[40rem]" role="alert">
				<h1 class="section-head">The startup did not load</h1>
				<p class="mt-4 text-lg">
					The database did not answer. Start it with docker compose up -d, then try again.
				</p>
				<Button href={resolve('/today')} variant="primary" class="mt-6">
					Back to Pick startups
				</Button>
			</div>
		{:else}
			<h1 class="section-head max-w-[20ch]">Write to {s.name}</h1>

			{#if weak && s.status !== 'skipped'}
				<div class="weak mt-5" role="note">
					<p class="min-w-0 flex-1 break-words">{weak}</p>
					<Button
						variant="outline"
						size="sm"
						disabled={busy !== null}
						onclick={() => (s.status === 'new' ? decide('skip') : skipKept())}
					>
						{busy === 'skip' ? 'Skipping…' : 'Skip it'}
					</Button>
				</div>
			{/if}
			{#if note}<p class="mt-3 text-sm" role="status">{note}</p>{/if}

			<div class="mt-8 grid gap-10 lg:mt-10 lg:grid-cols-12 lg:gap-8">
				<aside class="min-w-0 lg:col-span-4" aria-label="About {s.name}">
					<StartupClip startup={s} />
					<div class="mt-6">
						<LinkedinLink
							href={s.linkedinUrl}
							search={linkedinCompanySearch(s.name)}
							label="Company LinkedIn"
							who={s.name}
							endpoint="/api/startups/{s.id}"
							example="https://www.linkedin.com/company/acme"
						/>
					</div>

					<details class="more mt-6 border-t pt-3">
						<summary class="cursor-pointer font-medium">More about {s.name}</summary>
						<dl class="mt-3 grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
							<dt class="text-muted">Round</dt>
							<dd>{s.round ?? 'Not in the article'}</dd>
							<dt class="text-muted">Amount</dt>
							<dd>{amountOf(s) ?? 'Not disclosed'}</dd>
							{#if s.fundedAt}
								<dt class="text-muted">Funded</dt>
								<dd>{formatDate(s.fundedAt)}</dd>
							{/if}
							<dt class="text-muted">Source</dt>
							<dd class="break-words">
								{#if s.sourceUrl}
									<a class="underline" href={s.sourceUrl} target="_blank" rel="noopener noreferrer">
										{s.sourceName}<span class="sr-only"> (opens in a new tab)</span>
									</a>
								{:else}{s.sourceName}{/if}
							</dd>
						</dl>
						{#if detail.facts.length > 0}
							<h2 class="mt-4 text-sm font-medium">What we know</h2>
							<ul class="mt-1 text-sm">
								{#each detail.facts as f (f.id)}
									<li class="border-b py-2 break-words">
										{f.text}
										<a
											class="text-muted underline"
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
						{#if s.lastError}<p class="mt-3 text-sm" role="alert">{s.lastError}</p>{/if}
						{#if s.domain}
							<Button
								variant="quiet"
								size="sm"
								class="mt-2 px-0"
								disabled={busy !== null}
								onclick={readAgain}
							>
								{busy === 'research' ? 'Reading their site…' : 'Read their site again'}
							</Button>
						{/if}
					</details>
				</aside>

				<div class="min-w-0 lg:col-span-8">
					{#if s.status === 'new'}
						<div class="max-w-[40rem]">
							<p class="text-lg">Keep {s.name} to start writing to them.</p>
							<div class="mt-4 flex flex-wrap gap-2">
								<Button variant="primary" disabled={busy !== null} onclick={() => decide('keep')}>
									{busy === 'keep' ? 'Keeping…' : 'Keep'}
								</Button>
								<Button variant="outline" disabled={busy !== null} onclick={() => decide('skip')}>
									Skip
								</Button>
							</div>
						</div>
					{:else if s.status === 'skipped'}
						<div class="max-w-[40rem]">
							<p class="text-lg">You skipped {s.name}.</p>
							<Button href={resolve('/today')} variant="primary" class="mt-4">
								Back to Pick startups
							</Button>
						</div>
					{:else}
						<ol class="steps" aria-label="Steps to write to {s.name}">
							{#each STEPS as step, i (step.id)}
								{const done = $derived(stepIndex(step.id) < stepIndex(current) && step.id !== open)}
								{const isOpen = $derived(step.id === open)}
								<li class="step" data-state={isOpen ? 'open' : done ? 'done' : 'later'}>
									<div class="step-head">
										<span class="step-num tnum" aria-hidden="true">
											{#if done}
												<svg viewBox="0 0 16 16" class="tick"><path d="M3 8.5l3.2 3L13 4.5" /></svg>
											{:else}{i + 1}{/if}
										</span>
										<h2
											class="step-title"
											aria-current={isOpen ? 'step' : undefined}
											aria-label={done ? `${step.label}, done` : undefined}
										>
											{step.label}
										</h2>
										{#if done}
											<span class="step-sum min-w-0 truncate text-muted">{summary(step.id)}</span>
											<Button
												variant="quiet"
												size="sm"
												class="ml-auto px-1"
												onclick={() => (reopened = step.id)}
											>
												Change<span class="sr-only"> {step.label.toLowerCase()}</span>
											</Button>
										{/if}
									</div>
									{#if isOpen}
										<div class="step-body">
											{#if step.id === 'website'}
												<WebsiteFix startup={s} ondone={() => (reopened = null)} />
											{:else if step.id === 'person'}
												<ChoosePerson startup={s} {people} ondone={() => (reopened = null)} />
											{:else if step.id === 'role'}
												<ChooseRole
													startup={s}
													factText={detail.facts.map((f) => f.text).join(' ')}
													ondone={() => (reopened = null)}
												/>
											{:else if chosen}
												<GetEmail person={chosen} {lowCredits} />
											{/if}
										</div>
									{/if}
								</li>
							{/each}
						</ol>
					{/if}
				</div>
			</div>
		{/if}
	</div>
</div>

<style>
	.weak {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem 1rem;
		max-width: 52rem;
		padding: 0.75rem 1rem;
		border-radius: var(--radius-panel);
		background: var(--color-sand);
	}
	.steps {
		border-top: 1px solid var(--color-line);
	}
	.step {
		border-bottom: 1px solid var(--color-line);
	}
	.step-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.75rem;
		min-height: 3.5rem;
		padding-block: 0.75rem;
	}
	.step-num {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 1.75rem;
		height: 1.75rem;
		border: 1px solid var(--color-line-strong);
		border-radius: var(--radius-pill);
		font-size: var(--text-sm);
	}
	.step[data-state='open'] .step-num {
		border-color: var(--color-ink);
		background: var(--color-ink);
		color: var(--color-paper);
	}
	.step[data-state='done'] .step-num {
		border-color: var(--color-green);
		background: var(--color-green);
	}
	.tick {
		width: 0.9rem;
		height: 0.9rem;
		fill: none;
		stroke: var(--color-paper);
		stroke-width: 2.2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.step-title {
		font-size: var(--text-lg);
		font-weight: 500;
	}
	.step[data-state='later'] .step-title {
		color: var(--color-muted);
		font-weight: 400;
	}
	.step[data-state='open'] .step-title {
		font-size: var(--text-xl);
	}
	/* On phones the summary takes its own line under the title, so long domains never squeeze it. */
	.step-sum {
		order: 3;
		flex-basis: 100%;
		padding-left: 2.5rem;
	}
	.step-body {
		padding: 0.25rem 0 2rem 2.5rem;
	}
	@media (min-width: 40rem) {
		.step-sum {
			order: 0;
			flex: 0 1 auto;
			padding-left: 0;
		}
	}
	@media (max-width: 39.99rem) {
		.step-body {
			padding-left: 0;
		}
	}
</style>
