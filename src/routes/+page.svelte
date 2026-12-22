<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import Mark from '#lib/components/Mark.svelte';
	import Hero from '#lib/components/landing/Hero.svelte';
	import StartupFocus from '#lib/components/today/StartupFocus.svelte';
	import StartupList from '#lib/components/today/StartupList.svelte';
	import { startups } from '#lib/sample-data/index.js';
	import { sceneFor } from '#lib/today.js';

	// The Product section is the real Today panel, driven by sample data and local state only.
	const shortlist = startups.filter((s) => s.status === 'new').sort((a, b) => b.score - a.score);
	let pickedId = $state(shortlist[0].id);
	const picked = $derived(shortlist.find((s) => s.id === pickedId) ?? shortlist[0]);

	const steps = [
		{ title: 'Find the startup.', text: 'Fresh funding news, scored for fit, in one list.' },
		{ title: 'Find the founder.', text: 'One person per startup. A listed work email first.' },
		{
			title: 'Write the email.',
			text: 'Your template, plus a short opening built from sourced facts.'
		},
		{ title: 'You hit send.', text: 'Read it, edit it, approve it. It goes out from your Gmail.' }
	];

	const rules = [
		{
			title: 'You approve every email.',
			text: 'Nothing goes out until you approve that exact text. No auto-send, no approve all.'
		},
		{
			title: 'One person per startup.',
			text: 'One founder or engineering lead per company, and never anyone who said no.'
		},
		{
			title: 'Every fact has a source.',
			text: 'Each line about a startup links back to the page it came from.'
		}
	];

	// Answers come only from AGENTS.md.
	const faqs = [
		{
			q: 'Does it ever send email on its own?',
			a: 'No. Every email waits for you to approve that exact text, and there is no approve all button. Dry run is on by default, so approved emails are logged, not sent, until you switch it off.'
		},
		{
			q: 'How does it find the founder’s email?',
			a: 'It looks for a publicly listed work email first, then asks finders like Hunter and GetProspect within their free credits. It never guesses an address and calls it verified. You can always paste one yourself.'
		},
		{
			q: 'Where do the startups come from?',
			a: 'Funding news feeds, or a startup you paste in. Each one is scored on AI or SaaS fit, a seed or Series A round, a small team, funding in the last 60 days, and hiring or remote.'
		},
		{
			q: 'Will the email sound like AI wrote it?',
			a: 'AI writes only a two or three sentence opening, built from facts with source links. Your template is used exactly as you saved it. Phrases like “I hope this email finds you well” are banned.'
		},
		{
			q: 'How many emails can I send?',
			a: 'Ten a day by default, enforced on the server. At most one follow-up, four or five days later, and it also needs your approval. Follow-ups stop after any reply or bounce.'
		}
	];
</script>

<svelte:head>
	<title>Rizzume | Cold emails to startups that just raised</title>
	<meta
		name="description"
		content="Rizzume finds newly funded startups, finds the founder's email, and writes a cold email that doesn't sound like a bot."
	/>
</svelte:head>

{#snippet wordmark()}
	<a href={resolve('/')} class="flex items-center gap-2 text-lg font-medium">
		<Mark />
		<span>Rizzume</span>
	</a>
{/snippet}

<main>
	<Hero />

	<!-- How it works -->
	<section id="how" class="mt-16 scroll-mt-8 border-y lg:mt-24" aria-labelledby="how-title">
		<div class="mx-auto w-full max-w-app border-x">
			<h2 id="how-title" class="section-head max-w-[16ch] px-4 pt-14 pb-10 lg:px-8 lg:pt-20">
				From funding news to founder’s inbox.
			</h2>
			<ol class="grid border-t md:grid-cols-2">
				{#each steps as step, i (step.title)}
					<li
						class="flex min-w-0 flex-col gap-6 border-b px-4 py-8 max-md:last:border-b-0 md:even:border-l md:nth-last-[-n+2]:border-b-0 lg:px-8 lg:py-10"
					>
						<div>
							<h3 class="heading-panel"><span class="tnum">{i + 1}.</span> {step.title}</h3>
							<p class="mt-2 max-w-[40ch] text-md text-muted">{step.text}</p>
						</div>

						<!-- Small demos of the real UI, decorative: the step text above says it in words. -->
						<div
							class="mt-auto rounded-panel border border-line bg-paper text-sm"
							aria-hidden="true"
						>
							{#if i === 0}
								{#each shortlist.slice(0, 2) as s, n (s.id)}
									<div
										class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-baseline gap-x-3 px-4 py-3 {n ===
										0
											? 'rounded-t-panel bg-sky'
											: 'border-t'}"
									>
										<span
											data-scene={sceneFor(s.id)}
											class="scene-swatch size-3.5 translate-y-0.5 self-start"
										></span>
										<span class="truncate text-base font-medium">{s.name}</span>
										<span class="tnum text-base font-medium">{s.score}</span>
									</div>
								{/each}
							{:else if i === 1}
								<div class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
									<span class="text-base font-medium">Maya, founder</span>
									<span
										class="inline-flex h-6 items-center rounded-full bg-green px-2.5 text-label font-medium text-paper"
									>
										Verified
									</span>
								</div>
								<p class="border-t px-4 py-3 break-all">maya@lumenledger.example.com</p>
							{:else if i === 2}
								<div class="p-3">
									<p class="rounded-panel bg-sky px-3 py-2.5 text-base">
										Saw you raised $3.2M to automate month-end close.
									</p>
									<p class="mt-2 px-1 text-muted">
										Source: <span class="text-navy underline">Ledger Weekly (sample)</span>
									</p>
								</div>
							{:else}
								<div class="flex flex-wrap items-center gap-3 px-4 py-3">
									<span class="inline-flex h-6 items-center rounded-full bg-sand px-2.5 text-label">
										resume.pdf
									</span>
									<span class="ml-auto font-medium">Reject</span>
									<span
										class="inline-flex h-8 items-center rounded-full border border-ink px-3 font-medium"
									>
										Approve and send
									</span>
								</div>
							{/if}
						</div>
					</li>
				{/each}
			</ol>
		</div>
	</section>

	<!-- Before / after -->
	<section class="border-b" aria-labelledby="ba-title">
		<div class="mx-auto w-full max-w-app border-x">
			<h2 id="ba-title" class="section-head max-w-[16ch] px-4 pt-14 pb-10 lg:px-8 lg:pt-20">
				Founders can smell a template.
			</h2>
			<div class="grid border-t md:grid-cols-2">
				<div class="min-w-0 px-4 py-8 lg:px-8 lg:py-10">
					<h3 class="label">The template</h3>
					<p class="mt-4 max-w-[44ch] text-lg leading-relaxed">
						<del class="text-muted">
							<span class="sr-only">Cut: </span>Dear Hiring Manager, I hope this email finds you
							well.
						</del>
						I am a
						<del class="text-muted"><span class="sr-only">Cut: </span>passionate</del>
						developer
						<del class="text-muted">
							<span class="sr-only">Cut: </span>and I was impressed by your cutting-edge company
						</del>. Please find my resume attached.
					</p>
				</div>
				<div class="min-w-0 border-t px-4 py-8 md:border-t-0 md:border-l lg:px-8 lg:py-10">
					<h3 class="label text-ink">The Rizzume version</h3>
					<p class="mt-4 max-w-[44ch] text-lg leading-relaxed">
						Hi Maya, saw you <mark class="bg-sky text-ink">
							raised $3.2M to automate month-end close
						</mark>. Also saw you’re
						<mark class="bg-sky text-ink">hiring two engineers and remote is fine</mark>. I build AI
						agents and backends, and I’d love to help.
					</p>
				</div>
			</div>
		</div>
	</section>

	<!-- Product: the real Today panel -->
	<section class="border-b" aria-labelledby="product-title">
		<div class="mx-auto w-full max-w-app border-x">
			<div class="px-4 pt-14 pb-10 lg:px-8 lg:pt-20">
				<h2 id="product-title" class="section-head">Your morning shortlist.</h2>
				<p class="mt-4 max-w-[48ch] text-lg">
					Keep the ones worth an email. Skip the rest. Sample startups, all made up.
				</p>
			</div>
			<div class="grid border-t lg:grid-cols-12">
				<div class="min-w-0 lg:col-span-8 lg:border-r">
					<StartupFocus startup={picked} />
				</div>
				<div class="border-t lg:col-span-4 lg:border-t-0">
					<StartupList
						undecided={shortlist}
						decided={[]}
						decisions={{}}
						selectedId={picked.id}
						onselect={(id: string) => (pickedId = id)}
					/>
				</div>
			</div>
		</div>
	</section>

	<!-- Control -->
	<section class="border-b bg-sky" aria-labelledby="control-title">
		<div class="mx-auto w-full max-w-app border-x border-line-strong">
			<h2 id="control-title" class="section-head max-w-[14ch] px-4 pt-14 pb-10 lg:px-8 lg:pt-20">
				Nothing sends without your yes.
			</h2>
			<ul class="grid border-t border-line-strong md:grid-cols-3">
				{#each rules as rule, i (rule.title)}
					<li
						class="min-w-0 px-4 py-8 lg:px-8 lg:py-10 {i > 0
							? 'border-t border-line-strong md:border-t-0 md:border-l'
							: ''}"
					>
						<h3 class="text-lg font-medium">{rule.title}</h3>
						<p class="mt-2 max-w-[34ch]">{rule.text}</p>
					</li>
				{/each}
			</ul>
		</div>
	</section>

	<!-- FAQ -->
	<section id="faq" class="scroll-mt-8 border-b" aria-labelledby="faq-title">
		<div class="mx-auto grid w-full max-w-app border-x lg:grid-cols-12">
			<h2 id="faq-title" class="section-head px-4 pt-14 pb-10 lg:col-span-4 lg:px-8 lg:pt-20">
				Questions
			</h2>
			<div class="border-t lg:col-span-8 lg:border-t-0 lg:border-l">
				{#each faqs as faq (faq.q)}
					<details class="group border-b last:border-b-0">
						<summary
							class="flex cursor-pointer list-none items-baseline justify-between gap-6 px-4 py-5 text-lg font-medium transition-colors duration-150 ease-quick hover:bg-periwinkle focus-visible:-outline-offset-2 lg:px-8 [&::-webkit-details-marker]:hidden"
						>
							<span class="min-w-0">{faq.q}</span>
							<span
								class="shrink-0 text-xl leading-none transition-transform duration-150 ease-quick group-open:rotate-45 motion-reduce:transition-none"
								aria-hidden="true"
							>
								+
							</span>
						</summary>
						<p class="max-w-[60ch] px-4 pb-6 text-md lg:px-8">{faq.a}</p>
					</details>
				{/each}
			</div>
		</div>
	</section>

	<!-- Closing -->
	<section aria-labelledby="close-title">
		<div class="mx-auto w-full max-w-app border-x px-4 pt-20 pb-24 lg:px-8 lg:pt-28 lg:pb-32">
			<h2 id="close-title" class="hero-title max-w-[12ch]">Go get that reply.</h2>
			<Button href={resolve('/today')} variant="primary" class="mt-8">Open Rizzume</Button>
		</div>
	</section>
</main>

<footer class="border-t">
	<div
		class="mx-auto flex w-full max-w-app flex-wrap items-center gap-x-8 gap-y-4 border-x px-4 py-6 lg:px-8"
	>
		{@render wordmark()}
		<nav aria-label="Footer" class="flex gap-5 text-sm">
			<a href="#how" class="hover:underline">How it works</a>
			<a href="#faq" class="hover:underline">FAQ</a>
			<a href={resolve('/today')} class="hover:underline">Open Rizzume</a>
		</nav>
		<p class="text-sm text-muted sm:ml-auto">Runs on your own laptop. Sample data is fictional.</p>
	</div>
</footer>
