<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import Mark from '#lib/components/Mark.svelte';
	import { playHero } from './hero-motion.js';
	import { tornClip as torn } from './torn.js';

	let section = $state<HTMLElement | null>(null);
	let canReplay = $state(false);
	let replay = () => {};

	onMount(() => {
		if (!section || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		try {
			const hero = playHero(section);
			replay = hero.replay;
			canReplay = true;
			return hero.destroy;
		} catch (err) {
			// If the motion code fails, show the finished scene instead of a blank desk.
			document.documentElement.classList.remove('js');
			console.error('Hero animation failed', err);
		}
	});
</script>

<section bind:this={section} class="hero relative bg-sky" aria-labelledby="hero-title">
	<div class="hero-grid relative mx-auto flex w-full max-w-app flex-col border-x lg:min-h-dvh">
		<header class="flex h-16 shrink-0 items-center gap-6 border-b px-4 lg:px-8">
			<a href={resolve('/')} class="flex items-center gap-2 text-lg font-medium">
				<Mark />
				<span>Rizzume</span>
			</a>
			<nav aria-label="Main" class="ml-auto flex items-center gap-5 text-sm font-medium">
				<a href="#how" class="hover:underline max-sm:hidden">How it works</a>
				<a href="#faq" class="hover:underline max-sm:hidden">FAQ</a>
				<Button href={resolve('/today')} variant="primary" size="sm">Open Rizzume</Button>
			</nav>
		</header>

		<div class="grid flex-1 lg:grid-cols-12">
			<div
				class="flex min-w-0 flex-col justify-center px-4 pt-10 pb-8 lg:col-span-5 lg:px-8 lg:py-12"
			>
				<h1 id="hero-title" data-intro class="hero-title max-w-[10ch]">
					They just raised. Shoot your shot.
				</h1>
				<p class="mt-6 max-w-[34ch] text-lg">
					Rizzume turns funding news into cold emails founders actually want to open.
				</p>
				<div class="mt-8 flex flex-wrap gap-3">
					<Button href={resolve('/today')} variant="primary">Open Rizzume</Button>
					<Button href="#how" variant="outline">See how it works</Button>
				</div>
			</div>

			<!-- The desk: decorative story of the sentence on the left, so readers get it as one figure. -->
			<figure
				class="desk relative min-w-0 border-t px-4 pt-8 pb-10 lg:col-span-7 lg:flex lg:flex-col lg:justify-center lg:border-t-0 lg:border-l lg:px-10 lg:py-10"
				aria-label="A funding news clipping about Lumen Ledger raising $3.2M becomes a cold email to its founder, Maya, stamped ready for your OK."
			>
				<div class="stage" aria-hidden="true">
					<div class="clip-wrap" data-depth="6" style="--x: 6; --y: 24; --w: 238; --r: -7deg">
						<div class="clip" data-intro data-drop style="clip-path: {torn(7)}">
							<p class="news-head">Paperkite closes $4.5M seed for customs paperwork</p>
							<div class="halftone ht-sun"></div>
							<p class="news-body">
								The Gurugram team reads shipping documents and fills in the forms by API.
							</p>
							<span class="mottle"></span>
						</div>
					</div>

					<div class="clip-wrap" data-depth="9" style="--x: 312; --y: 6; --w: 232; --r: 6deg">
						<div class="clip" data-intro data-drop style="clip-path: {torn(23)}">
							<p class="news-head">Quillpond picks up pre-seed to tidy meeting notes</p>
							<p class="news-body">
								A team of four, remote first, turning messy notes into project updates.
							</p>
							<div class="halftone ht-steps"></div>
							<span class="mottle"></span>
						</div>
					</div>

					<div class="clip-wrap" data-depth="14" style="--x: 64; --y: 92; --w: 300; --r: -2deg">
						<div class="clip clip-front" data-intro data-drop style="clip-path: {torn(41)}">
							<p class="news-dateline">Bengaluru</p>
							<p class="news-head news-head-lg">
								Lumen Ledger <span class="hl-words" data-source>
									<span class="hl-mark" data-stroke></span>raises $3.2M
								</span> to automate month-end close
							</p>
							<div class="news-cols">
								<p class="news-body">
									The seed round pays for two engineering hires. The team of about nine says remote
									is fine.
								</p>
								<div class="halftone ht-bars"></div>
							</div>
							<span class="mottle"></span>
						</div>
					</div>
				</div>

				<div class="email rounded-panel border border-ink bg-paper" data-intro data-email>
					<div class="flex items-baseline gap-3 border-b px-4 py-2">
						<span class="label w-14 shrink-0">To</span>
						<span class="min-w-0 break-all">maya@lumenledger.example.com</span>
					</div>
					<div class="flex items-baseline gap-3 border-b px-4 py-2">
						<span class="label w-14 shrink-0">Subject</span>
						<span class="min-w-0 truncate font-medium">Intern for Lumen Ledger?</span>
					</div>
					<p class="email-body px-4 py-3">
						<span data-type>Hi Maya, I saw “Lumen Ledger</span>&nbsp;<mark
							class="email-slot bg-orange text-ink"
							data-mail-slot
						>
							raises $3.2M
						</mark><span data-type>
							” in the news. Congrats. I build AI agents and backends, and I’d love to help automate
							month-end close.
						</span>
					</p>
					<p class="stamp stamp-mark" data-intro data-stamp>Ready for your OK</p>
				</div>

				<span class="flyer" data-flyer aria-hidden="true">
					<span class="flyer-news">raises $3.2M</span>
					<span class="flyer-mail">raises $3.2M</span>
				</span>

				{#if canReplay}
					<Button
						variant="quiet"
						size="sm"
						class="absolute right-4 bottom-2 lg:right-8 lg:bottom-4"
						onclick={() => replay()}
					>
						Replay
					</Button>
				{/if}
			</figure>
		</div>

		<span class="grid-dot top-16 left-0 max-[81.25rem]:hidden" aria-hidden="true"></span>
		<span class="grid-dot top-16 left-full max-[81.25rem]:hidden" aria-hidden="true"></span>
		<span class="grid-dot top-16 left-5/12 max-lg:hidden" aria-hidden="true"></span>
		<span class="grid-dot top-full left-5/12 max-lg:hidden" aria-hidden="true"></span>
	</div>
</section>

<style>
	.hero-grid,
	.hero-grid :global(*) {
		border-color: var(--color-grid-on-sky);
	}
	.hero {
		border-bottom: 1px solid var(--color-grid-on-sky);
	}

	/* The desk is drawn in a 560 x 500 box; --u is one design pixel at the current width. */
	.desk {
		container-type: inline-size;
	}
	.stage {
		--u: calc(100cqw / 560);
		position: relative;
		aspect-ratio: 560 / 330;
	}
	.clip-wrap {
		position: absolute;
		left: calc(var(--u) * var(--x));
		top: calc(var(--u) * var(--y));
		width: calc(var(--u) * var(--w));
		filter: drop-shadow(
			0 calc(var(--u) * 6) calc(var(--u) * 8) color-mix(in srgb, var(--color-ink) 22%, transparent)
		);
	}
	.email {
		position: relative;
		z-index: 2;
		width: 100%;
		margin: calc(var(--u) * -70) 0 0 auto;
		font-size: var(--text-sm);
	}
	.email-body {
		line-height: 1.5;
	}
	.email-slot {
		padding-inline: 0.1em;
		border-radius: 2px;
	}
	@media (min-width: 40rem) {
		.email {
			width: calc(var(--u) * 360);
			min-width: 20rem;
			margin-top: calc(var(--u) * -110);
		}
	}
	@media (min-width: 80rem) {
		.email {
			font-size: var(--text-base);
		}
	}

	.stamp {
		position: absolute;
		right: 6%;
		bottom: -14%;
		rotate: -8deg;
	}

	.flyer {
		position: absolute;
		left: 0;
		top: 0;
		z-index: 3;
		display: grid;
		visibility: hidden;
		pointer-events: none;
		white-space: nowrap;
	}
	.flyer > span {
		grid-area: 1 / 1;
		padding-inline: 0.1em;
		border-radius: 2px;
		background: var(--color-orange);
		color: var(--color-ink);
	}
	.flyer-news {
		font-family: var(--font-news);
		font-weight: 600;
	}
	.flyer-mail {
		opacity: 0;
	}

	/* With script and motion allowed, the intro reveals these; otherwise they show finished. */
	@media (prefers-reduced-motion: no-preference) {
		:global(html.js) [data-intro] {
			visibility: hidden;
		}
	}
</style>
