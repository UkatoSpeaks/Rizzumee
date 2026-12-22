<script lang="ts">
	import { onMount } from 'svelte';

	// The sample email. `fact` keys a phrase to the tag naming where it came from.
	const segments: { text: string; fact?: 'funding' | 'careers' }[] = [
		{ text: 'Hi Maya, saw you ' },
		{ text: 'raised $3.2M to automate month-end close', fact: 'funding' },
		{ text: '. Also saw you’re ' },
		{ text: 'hiring two engineers and remote is fine', fact: 'careers' },
		{ text: '. I build AI agents and backends, and I’d love to help.' }
	];
	const fullText = segments.map((s) => s.text).join('');
	const starts = segments.map((_, i) =>
		segments.slice(0, i).reduce((n, s) => n + s.text.length, 0)
	);

	// Starts finished, so the email reads complete with no script or with reduced motion.
	let shown = $state(fullText.length);
	const typing = $derived(shown < fullText.length);
	const factDone = (fact: 'funding' | 'careers') => {
		const i = segments.findIndex((s) => s.fact === fact);
		return shown >= starts[i] + segments[i].text.length;
	};

	onMount(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		shown = 0;
		let timer: ReturnType<typeof setInterval> | undefined;
		const wait = setTimeout(() => {
			timer = setInterval(() => {
				shown += 1;
				if (shown >= fullText.length) clearInterval(timer);
			}, 26);
		}, 700);
		return () => {
			clearTimeout(wait);
			clearInterval(timer);
		};
	});
</script>

<figure
	class="overflow-hidden rounded-panel border border-ink bg-paper text-ink"
	aria-label="A sample cold email written with Rizzume"
>
	<div class="flex items-baseline gap-4 border-b px-5 py-3">
		<span class="label w-14 shrink-0 sm:w-16">To</span>
		<span class="min-w-0 break-all">maya@lumenledger.example.com</span>
	</div>
	<div class="flex items-baseline gap-4 border-b px-5 py-3">
		<span class="label w-14 shrink-0 sm:w-16">Subject</span>
		<span class="min-w-0 font-medium">Intern for Lumen Ledger?</span>
	</div>

	<div class="grid px-5 py-5 text-md leading-relaxed">
		<p class="sr-only">{fullText}</p>
		<!-- The full text holds the height so the window never grows while it types. -->
		<p class="invisible [grid-area:1/1]" aria-hidden="true">{fullText}</p>
		<p class="[grid-area:1/1]" aria-hidden="true">
			{#each segments as seg, i (i)}
				{const part = $derived(seg.text.slice(0, Math.max(0, shown - starts[i])))}
				{#if seg.fact && part}
					<mark class="text-ink {seg.fact === 'funding' ? 'bg-sky' : 'bg-periwinkle'}">{part}</mark>
				{:else}
					{part}
				{/if}
			{/each}{#if typing}<span class="ml-px inline-block h-[1.1em] w-0.5 translate-y-[0.2em] bg-ink"
				></span>{/if}
		</p>
	</div>

	<figcaption class="flex flex-wrap items-center gap-2 border-t px-5 py-3 text-sm">
		<span class="mr-1 text-muted">Facts used</span>
		<span
			class="inline-flex h-6 items-center rounded-full bg-sky px-2.5 font-medium transition-opacity duration-200 {factDone(
				'funding'
			)
				? 'opacity-100'
				: 'opacity-0'}"
		>
			Funding news
		</span>
		<span
			class="inline-flex h-6 items-center rounded-full bg-periwinkle px-2.5 font-medium transition-opacity duration-200 {factDone(
				'careers'
			)
				? 'opacity-100'
				: 'opacity-0'}"
		>
			Careers page
		</span>
	</figcaption>
</figure>
