// Torn paper edges as clip-path polygons. Seeded, so the server and the browser draw the same tear.
function seeded(seed: number) {
	let s = seed;
	return () => (s = (s * 9301 + 49297) % 233280) / 233280;
}

/** A clipping torn along its top and bottom; depth is a percent of its height. */
export function tornClip(seed: number, depth = 2.6): string {
	const rand = seeded(seed);
	const top: string[] = [];
	const bottom: string[] = [];
	for (let x = 0; x <= 100; x += 3.5) {
		top.push(`${x.toFixed(1)}% ${(rand() * depth).toFixed(2)}%`);
		bottom.unshift(`${x.toFixed(1)}% ${(100 - depth + rand() * depth).toFixed(2)}%`);
	}
	return `polygon(${[...top, '100% 50%', ...bottom, '0% 50%'].join(', ')})`;
}

/** A section torn along its top edge only, in pixels so the tear stays the same on tall sections. */
export function tornTop(seed: number, depth = 20): string {
	const rand = seeded(seed);
	const top: string[] = [];
	// Runs past both sides so the tear never leaves a slanted sliver at the screen edge.
	for (let x = -2; x <= 102; x += 1.6)
		top.push(`${x.toFixed(1)}% ${(rand() * depth).toFixed(1)}px`);
	return `polygon(${[...top, '102% 100%', '-2% 100%'].join(', ')})`;
}
