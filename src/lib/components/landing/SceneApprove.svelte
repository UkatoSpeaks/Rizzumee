<script lang="ts">
	import { gsap } from 'gsap';
	import { tornTop } from './torn.js';

	const HOLD_SECONDS = 1.1;

	let card = $state<HTMLElement | null>(null);
	let fill = $state<HTMLElement | null>(null);
	let stamp = $state<HTMLElement | null>(null);
	let plane = $state<SVGSVGElement | null>(null);
	let phase = $state<'idle' | 'approved' | 'sent'>('idle');
	let announcement = $state('');
	let hold: gsap.core.Tween | null = null;
	let flight: gsap.core.Timeline | null = null;
	// Set while Space or Enter is held, so the click those keys fire is not counted twice.
	let keyHold = false;

	const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

	function startHold() {
		if (phase !== 'idle' || !fill) return;
		hold?.kill();
		const done = Number(gsap.getProperty(fill, 'scaleY')) || 0;
		hold = gsap.to(fill, {
			scaleY: 1,
			duration: HOLD_SECONDS * (1 - done),
			ease: 'none',
			onComplete: approve
		});
	}

	function cancelHold() {
		if (phase !== 'idle' || !fill) return;
		hold?.kill();
		gsap.to(fill, { scaleY: 0, duration: 0.25, ease: 'power2.out' });
	}

	function approve() {
		if (phase !== 'idle' || !card || !stamp || !fill || !plane) return;
		hold?.kill();
		phase = 'approved';
		announcement = 'Approved. The email is on its way.';
		gsap.set(fill, { scaleY: 1 });
		if (reduced()) {
			gsap.set(stamp, { opacity: 1 });
			return;
		}
		// The stamp hits, the email folds into a paper plane, and the plane flies down and away.
		flight = gsap
			.timeline({ onComplete: () => (phase = 'sent') })
			.fromTo(
				stamp,
				{ opacity: 0, scale: 2, rotation: -20 },
				{ opacity: 1, scale: 1, rotation: -8, duration: 0.22, ease: 'power4.in' }
			)
			.to(card, { y: 4, duration: 0.06, yoyo: true, repeat: 1 })
			.to(card, { scaleY: 0.06, rotation: -6, duration: 0.35, ease: 'power2.in' }, '+=0.35')
			.set(card, { opacity: 0 })
			.fromTo(plane, { opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1, duration: 0.15 }, '<')
			.to(plane, {
				x: 160,
				y: () => window.innerHeight * 0.9,
				rotation: 38,
				duration: 1.1,
				ease: 'power2.in'
			});
	}

	function reset() {
		flight?.kill();
		if (card && plane && stamp && fill) {
			gsap.set(card, { clearProps: 'all' });
			gsap.set(plane, { clearProps: 'all' });
			gsap.set(stamp, { clearProps: 'all' });
			gsap.set(fill, { scaleY: 0 });
		}
		phase = 'idle';
		announcement = '';
	}

	function onpointerdown(e: PointerEvent) {
		if (e.button !== 0 || reduced()) return;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		startHold();
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key !== ' ' && e.key !== 'Enter') return;
		e.preventDefault();
		if (e.repeat) return;
		keyHold = true;
		if (reduced()) approve();
		else startHold();
	}

	function onkeyup(e: KeyboardEvent) {
		if (e.key !== ' ' && e.key !== 'Enter') return;
		e.preventDefault();
		keyHold = false;
		cancelHold();
	}

	function onclick(e: MouseEvent) {
		// detail 0 is a click with no pointer: a screen reader or switch device. It approves at once.
		if ((e.detail === 0 && !keyHold) || reduced()) approve();
	}
</script>

<section
	class="scene scene-approve bg-sky"
	style="clip-path: {tornTop(29)}"
	aria-labelledby="approve-title"
	data-scene="approve"
>
	<div
		class="scene-inner relative mx-auto w-full max-w-app border-x px-4 pt-20 pb-24 lg:px-8 lg:pt-28 lg:pb-32"
	>
		<svg class="trail" data-trail="0.5,0 0.355,0.3 0.355,0.82 0.5,1" aria-hidden="true">
			<path pathLength="1" />
		</svg>

		<div class="relative z-[1] grid gap-10 lg:grid-cols-12">
			<div class="lg:col-span-4">
				<h2 id="approve-title" class="section-head">It waits for you</h2>
				<p class="mt-5 max-w-[30ch] text-lg">
					Rizzume never sends anything you haven’t read and approved.
				</p>
			</div>

			<div class="approve-stage relative lg:col-span-8">
				<div class="approve-card rounded-panel border border-ink bg-paper" bind:this={card}>
					<div class="flex items-baseline gap-3 border-b px-5 py-3">
						<span class="label w-16 shrink-0">To</span>
						<span class="min-w-0">maya@<wbr />lumenledger.example.com</span>
					</div>
					<div class="flex items-baseline gap-3 border-b px-5 py-3">
						<span class="label w-16 shrink-0">Subject</span>
						<span class="min-w-0 font-medium">Intern for Lumen Ledger?</span>
					</div>
					<p class="px-5 py-4 text-md leading-relaxed">
						Hi Maya, saw you raised $3.2M and are hiring two engineers. I build AI agents and
						backends, and I’d love to help.
					</p>
					<p class="approve-stamp stamp-mark" bind:this={stamp}>Approved</p>
				</div>

				<svg
					class="approve-plane"
					bind:this={plane}
					viewBox="0 0 120 80"
					aria-hidden="true"
					focusable="false"
				>
					<path d="M4 40 116 6 70 74 56 48z" class="plane-paper" />
					<path d="M56 48 116 6 48 58z" class="plane-fold" />
				</svg>

				{#if phase === 'sent'}
					<div class="approve-done">
						<p class="text-xl font-medium">Approved. Off it goes.</p>
						<button
							type="button"
							class="mt-3 text-md underline underline-offset-4 hover:no-underline"
							onclick={reset}
						>
							Do it again
						</button>
					</div>
				{/if}

				<div class="approve-control">
					<button
						type="button"
						class="approve-btn"
						aria-describedby="approve-hint"
						aria-disabled={phase !== 'idle'}
						{onpointerdown}
						onpointerup={cancelHold}
						onpointercancel={cancelHold}
						onlostpointercapture={cancelHold}
						{onkeydown}
						{onkeyup}
						{onclick}
						oncontextmenu={(e) => e.preventDefault()}
					>
						<span class="approve-fill" bind:this={fill}></span>
						<span class="relative">{phase === 'idle' ? 'Approve' : 'Approved'}</span>
					</button>
					<p id="approve-hint" class="mt-3 text-center text-sm">
						<span class="hint-hold">Press and hold</span><span class="hint-press">
							Press to approve
						</span>
					</p>
				</div>
			</div>
		</div>
		<p class="sr-only" role="status" aria-live="polite">{announcement}</p>
	</div>
</section>

<style>
	.approve-stage {
		display: grid;
		justify-items: center;
		gap: 2rem;
	}
	.approve-card,
	.approve-plane,
	.approve-done {
		grid-area: 1 / 1;
	}
	.approve-card {
		position: relative;
		width: min(34rem, 100%);
		transform-origin: center top;
	}
	.approve-stamp {
		position: absolute;
		right: 1.25rem;
		bottom: -0.9rem;
		rotate: -8deg;
		opacity: 0;
		font-size: var(--text-md);
	}
	.approve-plane {
		width: 7.5rem;
		align-self: center;
		opacity: 0;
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
	.approve-done {
		align-self: center;
		text-align: center;
	}
	.approve-control {
		justify-self: end;
	}
	.approve-btn {
		position: relative;
		display: grid;
		place-items: center;
		width: 9.5rem;
		height: 9.5rem;
		overflow: hidden;
		white-space: nowrap;
		border: 2px solid var(--color-ink);
		border-radius: 999px;
		background: var(--color-paper);
		color: var(--color-ink);
		font-size: var(--text-lg);
		font-weight: 500;
		touch-action: manipulation;
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		transition: background-color 150ms var(--ease-quick);
	}
	.approve-btn:hover:not([aria-disabled='true']) {
		background: var(--color-periwinkle);
	}
	.approve-btn:active:not([aria-disabled='true']) {
		transform: translateY(1px);
	}
	.approve-btn[aria-disabled='true'] {
		cursor: default;
	}
	.approve-btn:focus-visible {
		outline: 2px solid var(--color-ink);
		outline-offset: 4px;
	}
	/* The hold fills the circle from the bottom; ink on orange is 4.7:1. */
	.approve-fill {
		position: absolute;
		inset: 0;
		background: var(--color-orange);
		transform: scaleY(0);
		transform-origin: bottom;
	}
	.hint-press {
		display: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.hint-hold {
			display: none;
		}
		.hint-press {
			display: inline;
		}
	}
	@media (min-width: 64rem) {
		.approve-stage {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: center;
		}
		.approve-card,
		.approve-plane,
		.approve-done {
			grid-column: 1;
		}
		.approve-control {
			grid-column: 2;
			grid-row: 1;
			margin-left: -2.5rem;
			z-index: 2;
		}
	}
</style>
