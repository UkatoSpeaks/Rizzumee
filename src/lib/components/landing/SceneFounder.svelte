<script lang="ts">
	import { tornClip, tornTop } from './torn.js';
</script>

<section
	class="scene scene-founder bg-gold"
	style="clip-path: {tornTop(11)}"
	aria-labelledby="founder-title"
	data-scene="founder"
>
	<div
		class="scene-inner relative mx-auto w-full max-w-app border-x px-4 pt-20 pb-20 lg:px-8 lg:pt-28 lg:pb-28"
	>
		<svg class="trail" data-trail="0.5,0 0.82,0.24 0.56,0.66 0.75,1" aria-hidden="true">
			<path pathLength="1" />
		</svg>

		<h2 id="founder-title" class="section-head relative z-[1] max-w-[18ch]">
			Then, the one person worth writing to
		</h2>

		<div
			class="founder-stage relative z-[1] mt-12 grid gap-10 lg:mt-16 lg:grid-cols-12 lg:items-center"
			data-founder-stage
		>
			<div class="founder-pair relative lg:col-span-8">
				<!-- The card starts tucked behind the clipping and slides out to the right. -->
				<div class="founder-card rounded-panel border border-ink bg-paper" data-founder-card>
					<p class="text-xl leading-none font-medium">Maya</p>
					<p class="mt-2 text-md">Founder, Lumen Ledger</p>
					<p class="mt-4 border-t pt-3 text-sm">maya@<wbr />lumenledger.example.com</p>
					<p class="founder-stamp stamp-mark" data-founder-stamp>Verified</p>
				</div>

				<div class="founder-clip" data-founder-clip>
					<div class="clip clip-front" style="clip-path: {tornClip(41)}">
						<p class="news-dateline">Bengaluru</p>
						<p class="news-head news-head-lg">
							Lumen Ledger <span class="hl-words"><span class="hl-mark"></span>raises $3.2M</span> to
							automate month-end close
						</p>
						<div class="news-cols">
							<p class="news-body">
								The seed round pays for two engineering hires. The team of about nine says remote is
								fine.
							</p>
							<div class="halftone ht-bars"></div>
						</div>
						<span class="mottle"></span>
					</div>
				</div>
			</div>

			<div class="lg:col-span-4">
				<div class="facedown" aria-hidden="true">
					<span style="--r: -9deg; --x: 0"></span>
					<span style="--r: 4deg; --x: 1"></span>
					<span style="--r: 12deg; --x: 2"></span>
				</div>
				<p class="mt-6 max-w-[26ch] text-lg">One person per startup. No mass emailing.</p>
			</div>
		</div>
	</div>
</section>

<style>
	.founder-pair {
		display: grid;
		/* Tall enough on phones that the clipping only covers the card's top edge. */
		min-height: 26rem;
	}
	.founder-clip,
	.founder-card {
		grid-area: 1 / 1;
	}
	.founder-clip {
		--u: 1.05px;
		position: relative;
		z-index: 2;
		width: min(22rem, 78%);
		align-self: start;
		filter: drop-shadow(0 8px 10px color-mix(in srgb, var(--color-ink) 25%, transparent));
	}
	.founder-clip :global(.clip) {
		rotate: -3deg;
	}
	.founder-card {
		position: relative;
		z-index: 1;
		justify-self: end;
		align-self: end;
		width: min(19rem, 74%);
		margin-bottom: -1rem;
		padding: 1.25rem 1.25rem 1.5rem;
		rotate: 2deg;
	}
	.founder-stamp {
		position: absolute;
		right: 1rem;
		top: 1rem;
		rotate: -10deg;
	}
	.facedown {
		position: relative;
		height: 9rem;
	}
	/* Face-down cards: the other people at the company, left alone on purpose. */
	.facedown span {
		position: absolute;
		left: calc(var(--x) * 3.25rem);
		top: 0;
		width: 7rem;
		height: 9rem;
		rotate: var(--r);
		border: 1px solid var(--color-line-strong);
		border-radius: var(--radius-panel);
		background-color: var(--color-sand);
		background-image: radial-gradient(circle, var(--color-line-strong) 0 1px, transparent 1.5px);
		background-size: 6px 6px;
	}
	@media (min-width: 64rem) {
		.founder-pair {
			min-height: 24rem;
		}
		.founder-card {
			width: 21rem;
			margin-right: 6%;
		}
	}
</style>
