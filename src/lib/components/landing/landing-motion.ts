// Scroll story below the hero: news > pick > founder > email > your OK > sent.
// Desktop (1024px+) pins The Pick and The Email and scrubs with the scroll in both directions.
// Smaller screens never pin: each scene plays once as it enters. Reduced motion runs none of this,
// so every scene shows its finished state, and the orange line is drawn in full.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';

gsap.registerPlugin(ScrollTrigger, MotionPathPlugin);

import { smoothPath, type Pt } from './trail.js';

// Strokes are drawn on a 0 to 1 scale (pathLength="1"), so GSAP must not round them to whole px.

const q = <T extends Element = HTMLElement>(root: ParentNode, sel: string) =>
	root.querySelector<T>(sel)!;
const qa = <T extends Element = HTMLElement>(root: ParentNode, sel: string) => [
	...root.querySelectorAll<T>(sel)
];

const trailPoints = new WeakMap<SVGSVGElement, Pt[]>();
/** How far each scene tucks under the one above (`.scene` margin-top in landing.css). */
const TUCK = 20;

/** Each section's stretch of the line, in pixels of its container. "land" is the plane's spot. */
function drawTrails(root: HTMLElement) {
	for (const svg of qa<SVGSVGElement>(root, 'svg.trail')) {
		const box = svg.parentElement!;
		const w = box.clientWidth;
		const h = box.clientHeight;
		// Phones have no free lane between words, so the line rides the right gutter.
		const gutter = window.innerWidth < 640;
		const pts = (svg.dataset.trail ?? '').split(' ').map((token): Pt => {
			if (token === 'land') {
				const land = q(box, '[data-land]').getBoundingClientRect();
				const b = box.getBoundingClientRect();
				return [land.left - b.left + land.width / 2, land.top - b.top + land.height / 2];
			}
			const [x, y] = token.split(',').map(Number);
			return [(gutter ? 0.975 : x) * w, y * h];
		});
		// Run each end straight through the 20px torn tuck so neighbouring pieces meet without a break.
		const [first, last] = [pts[0], pts.at(-1)!];
		if (first[1] === 0) pts.unshift([first[0], -TUCK]);
		if (last[1] === h) pts.push([last[0], h + TUCK]);
		trailPoints.set(svg, pts);
		svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
		q<SVGPathElement>(svg, 'path').setAttribute('d', smoothPath(pts));
	}
}

function sceneTimeline(section: HTMLElement, desktop: boolean, pin: boolean) {
	if (!desktop) {
		return gsap.timeline({
			scrollTrigger: { trigger: section, start: 'top 65%', toggleActions: 'play none none none' }
		});
	}
	return gsap.timeline({
		scrollTrigger: pin
			? {
					trigger: section,
					start: 'top top',
					end: '+=150%',
					pin: true,
					scrub: 0.6,
					anticipatePin: 1,
					invalidateOnRefresh: true
				}
			: { trigger: section, start: 'top 70%', end: 'center 50%', scrub: 0.6 }
	});
}

/** On small screens a scene plays once, in real time, at about this many seconds. */
function finish(tl: gsap.core.Timeline, desktop: boolean, trail: SVGPathElement | null) {
	if (desktop && trail && tl.scrollTrigger?.pin) {
		tl.fromTo(
			trail,
			{ strokeDashoffset: 1 },
			{ strokeDashoffset: 0, autoRound: false, duration: tl.duration(), ease: 'none' },
			0
		);
	}
	if (!desktop) tl.timeScale(tl.duration() / 2.4);
	return tl;
}

function pick(section: HTMLElement, desktop: boolean) {
	const stage = q(section, '[data-pick-stage]');
	const kept = qa(section, '[data-pick-kept]');
	const weak = qa(section, '[data-pick-weak]');
	const scores = qa(section, '[data-pick-score]');
	// Layout positions (no transforms), so a refresh mid-scroll still measures the true list.
	const scatterX = (row: HTMLElement) =>
		Number(row.dataset.fx) * (stage.clientWidth - row.offsetWidth) - row.offsetLeft;
	const scatterY = (row: HTMLElement) =>
		Number(row.dataset.fy) * (stage.clientHeight - row.offsetHeight) - row.offsetTop;
	const awayX = (el: HTMLElement) =>
		(Number(getComputedStyle(el).getPropertyValue('--fx')) > 0.5 ? 1 : -1) * stage.clientWidth;

	const tl = sceneTimeline(section, desktop, true);
	tl.fromTo(
		qa(section, '[data-pencil]'),
		{ strokeDashoffset: 1 },
		{ strokeDashoffset: 0, autoRound: false, duration: 0.22, stagger: 0.09, ease: 'power1.inOut' },
		0.1
	);
	tl.fromTo(
		weak,
		{ opacity: 1, x: 0, y: 0, rotation: 0 },
		{
			opacity: 0,
			x: (i) => awayX(weak[i]),
			y: 60,
			rotation: (i) => (i % 2 ? 14 : -14),
			duration: 0.7,
			stagger: 0.07,
			ease: 'power2.in'
		},
		1.0
	);
	tl.from(
		kept,
		{
			x: (i) => scatterX(kept[i]),
			y: (i) => scatterY(kept[i]),
			rotation: (i) => Number(kept[i].dataset.r),
			duration: 1,
			stagger: 0.05,
			ease: 'power2.inOut'
		},
		0.95
	);
	tl.from(scores, { opacity: 0, scale: 0.6, duration: 0.3, stagger: 0.06 }, 1.85);
	return finish(tl, desktop, q<SVGPathElement>(section, '.trail path'));
}

function founder(section: HTMLElement, desktop: boolean) {
	const clip = q(section, '[data-founder-clip]');
	const card = q(section, '[data-founder-card]');
	const tl = sceneTimeline(section, desktop, false);
	// The clipping slides left and the card comes out from behind it.
	tl.from(clip, { x: () => card.offsetWidth * 0.45, duration: 1, ease: 'power2.inOut' }, 0);
	tl.from(
		card,
		{ x: () => -card.offsetWidth * 0.75, rotation: -4, duration: 1, ease: 'power2.inOut' },
		0.1
	);
	tl.from(
		q(section, '[data-founder-stamp]'),
		{ opacity: 0, scale: 2, rotation: -25, duration: 0.25, ease: 'power4.in' },
		1.15
	);
	return finish(tl, desktop, null);
}

function email(section: HTMLElement, desktop: boolean) {
	const before = q(section, '[data-email-before]');
	const cliches = qa(section, '[data-cliche]');
	const keep = qa(section, '[data-keep]');
	const facts = qa(section, '[data-fact]');
	const glue = qa(section, '[data-glue]');

	// Start from the generic email; the finished line is the default in CSS.
	gsap.set(before, { opacity: 1 });
	gsap.set(glue, { opacity: 0 });
	gsap.set(facts[0], { x: -240, y: -50, rotation: -12, opacity: 0 });
	gsap.set(facts[1], { x: 240, y: 50, rotation: 10, opacity: 0 });

	const tl = sceneTimeline(section, desktop, true);
	cliches.forEach((word, i) => {
		const at = i * 0.55;
		tl.to(q(word, '[data-strike]'), { scaleX: 1, duration: 0.3, ease: 'power1.inOut' }, at);
		tl.to(
			word,
			{ y: 140, rotation: i % 2 ? 12 : -12, opacity: 0, duration: 0.45, ease: 'power2.in' },
			at + 0.3
		);
	});
	// Each fact lands as soon as the clichés above it clear, so a readable line is always on screen.
	const land = { x: 0, y: 0, rotation: 0, opacity: 1, duration: 0.6, ease: 'back.out(1.2)' };
	tl.to(glue[0], { opacity: 1, duration: 0.35 }, 0.9);
	tl.to(facts[0], land, 1.0);
	tl.to(keep, { opacity: 0, duration: 0.3 }, 1.6);
	tl.to(glue.slice(1), { opacity: 1, duration: 0.35, stagger: 0.1 }, 1.8);
	tl.to(facts[1], land, 1.9);
	return finish(tl, desktop, q<SVGPathElement>(section, '.trail path'));
}

function ending(section: HTMLElement) {
	const svg = q<SVGSVGElement>(section, 'svg.trail');
	const path = q<SVGPathElement>(svg, 'path');
	const plane = q(section, '[data-end-plane]');
	// Ends when the page does: the last section is shorter than a screen.
	const range = { trigger: section, start: 'top 85%', end: 'bottom bottom', scrub: 0.6 };
	gsap.fromTo(
		path,
		{ strokeDashoffset: 1 },
		{ strokeDashoffset: 0, autoRound: false, ease: 'none', scrollTrigger: range }
	);
	// The plane rides the drawn line itself, as an offset from its resting spot, so it lands exactly there.
	const flight = { p: 0 };
	return gsap.fromTo(
		flight,
		{ p: 0 },
		{
			p: 1,
			ease: 'none',
			scrollTrigger: range,
			onUpdate: () => {
				const end = trailPoints.get(svg)?.at(-1);
				if (!end) return;
				const pt = path.getPointAtLength(flight.p * path.getTotalLength());
				gsap.set(plane, { x: pt.x - end[0], y: pt.y - end[1], rotation: 18 * (1 - flight.p) });
			}
		}
	);
}

/** Draws the line through one section as that section scrolls past. */
function trailOnScroll(section: HTMLElement) {
	const path = section.querySelector<SVGPathElement>('.trail path');
	if (!path) return;
	gsap.fromTo(
		path,
		{ strokeDashoffset: 1 },
		{
			strokeDashoffset: 0,
			autoRound: false,
			ease: 'none',
			scrollTrigger: { trigger: section, start: 'top 75%', end: 'bottom 75%', scrub: 0.6 }
		}
	);
}

export function initLanding(root: HTMLElement) {
	drawTrails(root);
	const redraw = () => drawTrails(root);
	ScrollTrigger.addEventListener('refreshInit', redraw);

	const mm = gsap.matchMedia();
	mm.add(
		{
			desktop: '(min-width: 1024px) and (prefers-reduced-motion: no-preference)',
			mobile: '(max-width: 1023.98px) and (prefers-reduced-motion: no-preference)'
		},
		(ctx) => {
			const desktop = Boolean(ctx.conditions?.desktop);
			const scene = (name: string) => q(root, `[data-scene="${name}"]`);
			gsap.set(qa(root, '.trail path'), { strokeDashoffset: 1 });

			pick(scene('pick'), desktop);
			founder(scene('founder'), desktop);
			email(scene('email'), desktop);
			ending(scene('end'));

			for (const name of ['founder', 'approve', 'faq']) trailOnScroll(scene(name));
			if (!desktop) for (const name of ['pick', 'email']) trailOnScroll(scene(name));
		}
	);

	return () => {
		mm.revert();
		ScrollTrigger.removeEventListener('refreshInit', redraw);
	};
}
