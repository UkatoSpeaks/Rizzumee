<script lang="ts">
	import { tornClip, tornTop } from './torn.js';

	// Fictional sample startups. Kept ones scored 75 or above, the cut-off for "Strong fit".
	// fx/fy place each clipping in the pile as a share of the free space; r is its tilt.
	const kept = [
		{
			head: 'Lumen Ledger',
			fact: 'raises $3.2M',
			rest: 'to automate month-end close',
			score: 86,
			fx: 0.45,
			fy: 0.42,
			r: -3
		},
		{
			head: 'Brightfold raises $2.4M for interview scheduling',
			score: 83,
			fx: 0.95,
			fy: 0.24,
			r: 7
		},
		{
			head: 'Paperkite closes $4.5M seed for customs paperwork',
			score: 81,
			fx: 0,
			fy: 0.36,
			r: -10
		},
		{
			head: 'Saltwire raises $3M for support replies from your docs',
			score: 80,
			fx: 0.85,
			fy: 0.62,
			r: 4
		},
		{
			head: 'Quillpond picks up pre-seed to tidy meeting notes',
			score: 78,
			fx: 0.3,
			fy: 0.1,
			r: -5
		}
	];
	const weak = [
		{ head: 'Otterbase raises $8M Series A for lab sample tracking', fx: 0.05, fy: 0.02, r: -8 },
		{ head: 'Tiny Lantern Robotics lands $11M for warehouse robots', fx: 1, fy: 0, r: 6 },
		{ head: 'Mossgrid gets $1.8M for factory energy meters', fx: 0.1, fy: 0.78, r: 5 },
		{ head: 'Brick and Ladle raises $900K for cloud kitchens', fx: 0.98, fy: 0.9, r: -6 },
		{ head: 'Harbourline closes Series C for freight trucks', fx: 0.55, fy: 1, r: 3 }
	];
</script>

<section
	id="how"
	class="scene scene-pick bg-paper"
	style="clip-path: {tornTop(3)}"
	aria-labelledby="pick-title"
	data-scene="pick"
>
	<div
		class="scene-inner relative mx-auto grid w-full max-w-app border-x lg:h-full lg:grid-cols-12"
	>
		<svg class="trail" data-trail="0.4167,0 0.3,0.38 0.36,0.78 0.5,1" aria-hidden="true">
			<path pathLength="1" />
		</svg>

		<div class="relative z-[1] px-4 pt-20 pb-8 lg:col-span-4 lg:px-8 lg:pt-32">
			<h2 id="pick-title" class="section-head">Every morning, a pile of funding news</h2>
			<p class="mt-5 max-w-[30ch] text-md">Scored for fit, stage, team size and hiring.</p>
		</div>

		<div
			class="pick-stage relative z-[1] mx-4 mb-16 lg:col-span-8 lg:mx-8 lg:my-auto"
			data-pick-stage
		>
			<ol class="pick-list" aria-label="Ranked shortlist">
				{#each kept as k, i (k.score)}
					<li
						class="pick-row"
						data-pick-kept
						data-fx={k.fx}
						data-fy={k.fy}
						data-r={k.r}
						style="z-index: {10 - i}"
					>
						<div class="clip pick-clip" style="clip-path: {tornClip(60 + i * 7, 4)}">
							<p class="news-head min-w-0">
								{#if k.fact}
									{k.head} <span class="hl-words"><span class="hl-mark"></span>{k.fact}</span>
									{k.rest}
								{:else}
									{k.head}
								{/if}
							</p>
							<p class="pick-score" data-pick-score>
								<span class="tnum">{k.score}</span><span class="sr-only"> out of 100</span>
							</p>
							<span class="mottle"></span>
						</div>
					</li>
				{/each}
			</ol>

			{#each weak as w, i (w.head)}
				<div
					class="pick-weak"
					data-pick-weak
					style="--fx: {w.fx}; --fy: {w.fy}; --r: {w.r}deg"
					aria-hidden="true"
				>
					<div class="clip pick-clip" style="clip-path: {tornClip(90 + i * 11, 4)}">
						<p class="news-head">{w.head}</p>
						<svg class="pencil" viewBox="0 0 100 40" preserveAspectRatio="none">
							<path d="M6 6 L94 34" pathLength="1" data-pencil />
							<path d="M94 5 L7 35" pathLength="1" data-pencil />
						</svg>
						<span class="mottle"></span>
					</div>
				</div>
			{/each}
		</div>
	</div>
</section>

<style>
	.pick-stage {
		--row-w: min(30rem, 100%);
		--row-h: 5.25rem;
	}
	.pick-list {
		display: grid;
		gap: 0.625rem;
		width: var(--row-w);
	}
	.pick-row {
		position: relative;
		filter: drop-shadow(0 4px 6px color-mix(in srgb, var(--color-ink) 18%, transparent));
	}
	.pick-clip {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 1rem;
		min-height: var(--row-h);
		padding: 0.9rem 1.1rem;
	}
	.pick-clip :global(.news-head) {
		font-size: 18px;
	}
	.pick-score {
		font-family: var(--font-sans);
		font-size: var(--text-xl);
		font-weight: 500;
		line-height: 1;
	}
	/* Weak clippings sit in the pile; their finished state is gone, so no-JS readers see the list. */
	.pick-weak {
		position: absolute;
		left: calc((100% - var(--row-w)) * var(--fx));
		top: calc((100% - var(--row-h)) * var(--fy));
		width: var(--row-w);
		rotate: var(--r);
		opacity: 0;
		filter: drop-shadow(0 4px 6px color-mix(in srgb, var(--color-ink) 18%, transparent));
	}
	.pencil {
		position: absolute;
		inset: 8% 4%;
		width: 92%;
		height: 84%;
		overflow: visible;
	}
	.pencil path {
		fill: none;
		stroke: color-mix(in srgb, var(--color-ink) 80%, transparent);
		stroke-width: 2.5;
		stroke-linecap: round;
		stroke-dasharray: 1;
		stroke-dashoffset: 0;
	}
	@media (min-width: 64rem) {
		.pick-stage {
			--row-w: min(30rem, 62%);
			height: min(36rem, calc(100dvh - 10rem));
			display: flex;
			align-items: center;
		}
	}
</style>
