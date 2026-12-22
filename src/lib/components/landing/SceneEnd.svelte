<script lang="ts">
	import { resolve } from '$app/paths';
	import { Button } from '#lib/components/ui/button/index.js';
	import { tornTop } from './torn.js';
</script>

<section
	class="scene scene-end bg-ink text-paper"
	style="clip-path: {tornTop(47)}"
	aria-labelledby="end-title"
	data-scene="end"
>
	<div class="end-inner scene-inner relative mx-auto w-full max-w-app border-x">
		<!-- The last stretch of the line ends at the plane's landing spot (data-land). -->
		<svg class="trail" data-trail="0.5,0 0.86,0.22 0.7,0.45 land" aria-hidden="true">
			<path pathLength="1" />
		</svg>

		<div class="relative z-[1] px-4 pt-28 pb-24 lg:px-8 lg:pt-40 lg:pb-36">
			<div class="flex flex-wrap items-end gap-x-6 gap-y-4">
				<h2 id="end-title" class="hero-title">Your turn</h2>
				<span class="end-land" data-land aria-hidden="true">
					<span class="end-plane-move" data-end-plane>
						<svg class="end-plane" viewBox="0 0 120 80" focusable="false">
							<path d="M4 40 116 6 70 74 56 48z" class="plane-paper" />
							<path d="M56 48 116 6 48 58z" class="plane-fold" />
						</svg>
					</span>
				</span>
			</div>
			<Button href={resolve('/today')} variant="primary" class="mt-10">Open Rizzume</Button>
		</div>

		<footer
			class="relative z-[1] flex flex-wrap items-center gap-x-8 gap-y-3 border-t px-4 py-6 lg:px-8"
		>
			<a href={resolve('/')} class="text-lg font-medium">Rizzume</a>
			<nav aria-label="Footer" class="flex gap-5 text-sm">
				<a href="#how" class="hover:underline">How it works</a>
				<a href="#faq" class="hover:underline">FAQ</a>
				<a href={resolve('/today')} class="hover:underline">Open Rizzume</a>
			</nav>
			<p class="end-note text-sm sm:ml-auto">Runs on your own laptop. Sample data is fictional.</p>
		</footer>
	</div>
</section>

<style>
	.end-inner,
	.end-inner :global(*) {
		border-color: color-mix(in srgb, var(--color-paper) 20%, transparent);
	}
	/* Paper at 75% on ink is about 10:1. */
	.end-note {
		color: color-mix(in srgb, var(--color-paper) 75%, transparent);
	}
	.end-land {
		display: block;
		width: 5.5rem;
		margin-bottom: 0.6rem;
	}
	/* Finished state: the plane rests beside the heading. Motion moves it along the line. */
	.end-plane-move {
		display: block;
	}
	.end-plane {
		position: relative;
		z-index: 2;
		display: block;
		width: 100%;
		pointer-events: none;
	}
	.plane-paper {
		fill: var(--color-paper);
		stroke: var(--color-ink);
		stroke-width: 1.5;
		stroke-linejoin: round;
	}
	.plane-fold {
		fill: var(--color-sand);
		stroke: var(--color-ink);
		stroke-width: 1.5;
		stroke-linejoin: round;
	}
</style>
