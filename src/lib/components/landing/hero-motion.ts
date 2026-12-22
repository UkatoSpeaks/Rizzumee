// The hero's one-time story: clippings land, a fact is highlighted, flies into the email, the
// email types itself around it, and the stamp hits. Only transform and opacity move.
import { gsap } from 'gsap';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(MotionPathPlugin, SplitText);

const q = <T extends Element>(root: Element, sel: string) => root.querySelector<T>(sel)!;
const qa = <T extends Element>(root: Element, sel: string) => [...root.querySelectorAll<T>(sel)];

function rectIn(el: Element, frame: Element) {
	const r = el.getBoundingClientRect();
	const f = frame.getBoundingClientRect();
	return { x: r.left - f.left, y: r.top - f.top, w: r.width, h: r.height };
}

function build(root: HTMLElement): gsap.Context {
	return gsap.context(() => {
		const desk = q<HTMLElement>(root, '.desk');
		const h1 = q<HTMLElement>(root, '#hero-title');
		const drops = qa<HTMLElement>(root, '[data-drop]');
		const email = q<HTMLElement>(root, '[data-email]');
		const stroke = q<HTMLElement>(root, '[data-stroke]');
		const source = q<HTMLElement>(root, '[data-source]');
		const slot = q<HTMLElement>(root, '[data-mail-slot]');
		const stamp = q<HTMLElement>(root, '[data-stamp]');
		const flyer = q<HTMLElement>(root, '[data-flyer]');
		const flyerNews = q<HTMLElement>(flyer, '.flyer-news');
		const flyerMail = q<HTMLElement>(flyer, '.flyer-mail');

		// Measure before any tween moves things: where the words start and where they land.
		const from = rectIn(source, desk);
		const to = rectIn(slot, desk);
		const newsSize = parseFloat(getComputedStyle(source).fontSize);
		flyerNews.style.fontSize = `${newsSize}px`;
		flyerMail.style.fontSize = `${newsSize}px`;
		const flyW = flyer.getBoundingClientRect().width || from.w;
		const endScale = to.w / flyW;

		const lines = SplitText.create(h1, {
			type: 'lines',
			mask: 'lines',
			linesClass: 'hero-line'
		}).lines;
		const typed = qa<HTMLElement>(root, '[data-type]').flatMap(
			(el) => SplitText.create(el, { type: 'words,chars' }).chars as HTMLElement[]
		);

		gsap.set('[data-intro]', { visibility: 'visible' });
		const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

		// 1. Headline rises; clippings drop onto the desk one by one.
		tl.from(lines, { yPercent: 110, duration: 0.7, stagger: 0.09 }, 0);
		tl.from(
			drops,
			{
				y: -70,
				opacity: 0,
				scale: 1.08,
				rotation: (i) => (i % 2 ? 9 : -9),
				duration: 0.55,
				ease: 'back.out(1.3)',
				stagger: 0.28
			},
			0.25
		);
		tl.from(email, { y: 24, opacity: 0, duration: 0.45 }, 1.15);
		tl.set([slot, stamp], { opacity: 0 }, 0);
		tl.set(typed, { opacity: 0 }, 0);
		tl.set(stroke, { scaleX: 0 }, 0);

		// 2. The highlighter draws across "raises $3.2M".
		tl.to(stroke, { scaleX: 1, duration: 0.5, ease: 'power1.inOut' }, 1.55);

		// 3. The words lift off, fly on a curve and land in the email.
		const lift = { x: from.x, y: from.y - 10 };
		const end = { x: to.x, y: to.y };
		const peak = { x: (from.x + to.x) / 2 + 40, y: Math.min(from.y, to.y) - 70 };
		tl.set(
			flyer,
			{ visibility: 'visible', x: from.x, y: from.y, scale: 1, transformOrigin: '0 0' },
			2.15
		);
		tl.to(source, { opacity: 0.35, duration: 0.2 }, 2.15);
		tl.to(flyer, { y: lift.y, scale: 1.08, duration: 0.2, ease: 'power2.out' }, 2.15);
		tl.to(
			flyer,
			{
				motionPath: { path: [lift, peak, end], curviness: 1.25 },
				scale: endScale,
				duration: 0.85,
				ease: 'power2.inOut'
			},
			2.35
		);
		tl.to(flyerNews, { opacity: 0, duration: 0.4 }, 2.6);
		tl.to(flyerMail, { opacity: 1, duration: 0.4 }, 2.6);
		tl.set(slot, { opacity: 1 }, 3.2);
		tl.set(flyer, { visibility: 'hidden' }, 3.2);
		tl.to(source, { opacity: 1, duration: 0.3 }, 3.2);

		// 4. The rest of the email types around the landed words.
		tl.to(typed, { opacity: 1, duration: 0.01, stagger: 0.011, ease: 'none' }, 3.25);

		// 5. The stamp hits, and the email takes the knock.
		tl.fromTo(
			stamp,
			{ opacity: 0, scale: 1.9, rotation: -18 },
			{ opacity: 1, scale: 1, rotation: 0, duration: 0.22, ease: 'power4.in' },
			'>+0.15'
		);
		tl.to(email, { y: 3, duration: 0.06, yoyo: true, repeat: 1, ease: 'power1.out' }, '>-0.02');

		// Afterwards the clippings drift a few pixels with the pointer (mouse only).
		tl.call(() => {
			if (!matchMedia('(hover: hover)').matches) return;
			const wraps = qa<HTMLElement>(root, '.clip-wrap').map((el) => ({
				depth: Number(el.dataset.depth ?? 8),
				x: gsap.quickTo(el, 'x', { duration: 0.6, ease: 'power3.out' }),
				y: gsap.quickTo(el, 'y', { duration: 0.6, ease: 'power3.out' })
			}));
			const onMove = (e: PointerEvent) => {
				const r = desk.getBoundingClientRect();
				const nx = (e.clientX - r.left) / r.width - 0.5;
				const ny = (e.clientY - r.top) / r.height - 0.5;
				for (const w of wraps) {
					w.x(nx * w.depth);
					w.y(ny * w.depth);
				}
			};
			root.addEventListener('pointermove', onMove);
			listeners.push(() => root.removeEventListener('pointermove', onMove));
		});
	}, root);
}

let listeners: (() => void)[] = [];

/** Plays the hero once. Returns replay and destroy; the caller skips this under reduced motion. */
export function playHero(root: HTMLElement) {
	let ctx = build(root);
	const clear = () => {
		listeners.forEach((off) => off());
		listeners = [];
		ctx.revert();
		// The pointer drift is set after the intro, outside the context, so reset it by hand.
		gsap.set(root.querySelectorAll('.clip-wrap'), { x: 0, y: 0 });
	};
	return {
		replay: () => {
			clear();
			ctx = build(root);
		},
		destroy: clear
	};
}
