<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';

	let { open = $bindable(false), onadded }: { open: boolean; onadded: (id: string) => void } =
		$props();

	type Step = 'reading' | 'facts' | 'scoring' | 'done';
	type Event =
		| { type: 'step'; step: Exclude<Step, 'done'>; detail?: string }
		| { type: 'unreadable'; pages: { url: string; reason: string }[] }
		| { type: 'error'; message: string }
		| {
				type: 'done';
				startupId: number;
				name: string;
				score: number;
				facts: number;
				rejected: number;
				model: string;
				requests: number;
				cached: boolean;
				fallback: string | null;
		  };

	const STEPS: { id: Step; label: string }[] = [
		{ id: 'reading', label: 'Reading the site' },
		{ id: 'facts', label: 'Finding facts' },
		{ id: 'scoring', label: 'Scoring' },
		{ id: 'done', label: 'Done' }
	];

	let website = $state('');
	let articleUrl = $state('');
	let running = $state(false);
	let current = $state<Step | null>(null);
	let details = $state<Partial<Record<Step, string>>>({});
	let error = $state('');
	let unreadable = $state<{ url: string; reason: string }[]>([]);
	let pasted = $state<Record<string, string>>({});
	let result = $state<Extract<Event, { type: 'done' }> | null>(null);

	const stepIndex = $derived(current ? STEPS.findIndex((s) => s.id === current) : -1);

	function reset() {
		current = null;
		details = {};
		error = '';
		result = null;
	}

	$effect(() => {
		if (!open) {
			reset();
			unreadable = [];
			pasted = {};
		}
	});

	function handle(e: Event) {
		if (e.type === 'step') {
			current = e.step;
			if (e.detail) details[e.step] = e.detail;
		} else if (e.type === 'unreadable') {
			unreadable = e.pages;
			for (const p of e.pages) pasted[p.url] ??= '';
		} else if (e.type === 'error') error = e.message;
		else {
			current = 'done';
			result = e;
			unreadable = [];
		}
	}

	async function run(event?: SubmitEvent) {
		event?.preventDefault();
		if (running || !website.trim()) return;
		reset();
		running = true;
		// Every page offered for pasting is sent; an empty one means "skip it".
		const filled = { ...pasted };
		unreadable = [];
		try {
			const res = await fetch('/api/startups', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					website,
					articleUrl: articleUrl.trim() || undefined,
					pasted: Object.keys(filled).length ? filled : undefined
				})
			});
			if (!res.ok || !res.body) {
				const body = (await res.json().catch(() => null)) as { message?: string } | null;
				throw new Error(body?.message ?? `The app answered ${res.status}.`);
			}
			const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
			let buffer = '';
			for (;;) {
				const { value, done } = await reader.read();
				if (done) break;
				buffer += value;
				const lines = buffer.split('\n');
				buffer = lines.pop() ?? '';
				for (const line of lines) if (line.trim()) handle(JSON.parse(line) as Event);
			}
			if (result) await invalidateAll();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Research failed.';
		} finally {
			running = false;
		}
	}

	function show() {
		if (!result) return;
		const id = String(result.startupId);
		open = false;
		website = '';
		articleUrl = '';
		onadded(id);
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content
		class="max-h-[90dvh] gap-5 overflow-y-auto rounded-panel border border-ink bg-paper p-6 text-base ring-0 sm:max-w-lg"
	>
		<Dialog.Header>
			<Dialog.Title class="text-xl leading-tight">Add a startup</Dialog.Title>
			<Dialog.Description class="text-base text-ink">
				Paste its website. A funding article helps with the round and date.
			</Dialog.Description>
		</Dialog.Header>

		<form class="grid gap-4" onsubmit={run}>
			<label class="grid gap-1">
				<span class="font-medium">Website</span>
				<input
					class="field"
					type="text"
					inputmode="url"
					autocomplete="off"
					placeholder="acme.ai"
					required
					disabled={running}
					bind:value={website}
				/>
			</label>
			<label class="grid gap-1">
				<span class="font-medium">Funding article <span class="text-muted">(optional)</span></span>
				<input
					class="field"
					type="text"
					inputmode="url"
					autocomplete="off"
					placeholder="https://news.example.com/acme-raises-seed"
					disabled={running}
					bind:value={articleUrl}
				/>
			</label>

			{#if unreadable.length > 0}
				<div class="grid gap-4 border-t pt-4" role="alert">
					<p class="font-medium">
						{unreadable.length === 1 ? 'One page' : 'Some pages'} could not be read. Paste the text from
						your browser, or leave it empty to skip.
					</p>
					{#each unreadable as p (p.url)}
						<label class="grid gap-1">
							<span class="text-sm break-all"><span class="font-medium">{p.url}</span></span>
							<span class="text-sm text-muted">{p.reason}</span>
							<textarea class="field min-h-28 py-2" rows="5" bind:value={pasted[p.url]}></textarea>
						</label>
					{/each}
				</div>
			{/if}

			{#if current || error}
				<ol class="grid gap-1.5 border-t pt-4" aria-label="Research steps">
					{#each STEPS as step, i (step.id)}
						{const state = $derived(
							error && i === stepIndex
								? 'failed'
								: i < stepIndex || (step.id === 'done' && result)
									? 'done'
									: i === stepIndex
										? 'active'
										: 'waiting'
						)}
						<li class="flex items-baseline gap-3">
							<span class="w-4 shrink-0 text-center" aria-hidden="true">
								{state === 'done' ? '✓' : state === 'active' ? '•' : state === 'failed' ? '×' : '·'}
							</span>
							<span
								class={{ 'text-muted': state === 'waiting', 'font-medium': state === 'active' }}
							>
								{step.label}{#if state === 'active' && running}<span class="sr-only">
										(working)
									</span>…{/if}
							</span>
							{#if details[step.id]}<span class="text-sm text-muted">{details[step.id]}</span>{/if}
						</li>
					{/each}
				</ol>
			{/if}

			<p class="sr-only" role="status" aria-live="polite">
				{error
					? `Stopped: ${error}`
					: result
						? `Done. Added ${result.name}.`
						: current
							? STEPS[stepIndex]?.label
							: ''}
			</p>

			{#if error}
				<p class="text-sm" role="alert"><span class="font-medium">Stopped.</span> {error}</p>
			{/if}

			{#if result}
				<p>
					Added <span class="font-medium">{result.name}</span>: score
					<span class="tnum font-medium">{result.score}</span>,
					<span class="tnum">{result.facts}</span>
					{result.facts === 1 ? 'fact' : 'facts'} saved{#if result.rejected > 0}, <span
							class="tnum"
						>
							{result.rejected}
						</span> rejected because their sentence was not on the page{/if}.
				</p>
				<p class="text-sm text-muted">
					{result.cached
						? `Facts from an earlier read by ${result.model}, no new AI request.`
						: `Facts read by ${result.model} in ${result.requests} ${result.requests === 1 ? 'request' : 'requests'}.`}
				</p>
				{#if result.fallback}
					<p class="text-sm" role="alert">The main AI was skipped: {result.fallback}</p>
				{/if}
				{#if result.facts === 0}
					<p class="text-sm">
						No fact could be checked. If you keep it, it is marked as needing a fact and no draft is
						written.
					</p>
				{/if}
			{/if}

			<div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
				<Button variant="outline" type="button" onclick={() => (open = false)}>
					{result ? 'Close' : 'Cancel'}
				</Button>
				{#if result}
					<Button variant="primary" type="button" onclick={show}>Show it</Button>
				{:else}
					<Button variant="primary" type="submit" disabled={running || !website.trim()}>
						{running ? 'Researching…' : unreadable.length > 0 ? 'Continue' : 'Research it'}
					</Button>
				{/if}
			</div>
		</form>
	</Dialog.Content>
</Dialog.Root>

<style>
	.field {
		width: 100%;
		min-height: 40px;
		padding-inline: 12px;
		border: 1px solid var(--color-line-strong);
		border-radius: var(--radius-panel);
		background: var(--color-sheet);
		color: var(--color-ink);
	}
	.field:focus-visible {
		outline: 2px solid var(--color-ink);
		outline-offset: 2px;
	}
	.field:disabled {
		opacity: 0.6;
	}
</style>
