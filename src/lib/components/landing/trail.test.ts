import { describe, expect, it } from 'vitest';
import { smoothPath } from './trail.js';

describe('smoothPath', () => {
	it('starts at the first point and ends at the last', () => {
		const d = smoothPath([
			[0, 0],
			[50, 40],
			[100, 100]
		]);
		expect(d.startsWith('M0.0 0.0')).toBe(true);
		expect(d.endsWith('100.0 100.0')).toBe(true);
		expect(d.match(/C/g)).toHaveLength(2);
	});

	it('draws nothing for fewer than two points', () => {
		expect(smoothPath([[1, 1]])).toBe('');
	});
});
