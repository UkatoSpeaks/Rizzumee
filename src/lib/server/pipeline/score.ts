// The score comes from these rules only. The AI extracts information; it never picks the number.
import type { ScoreReasonRow, Signals } from '#lib/server/db/schema.js';

export interface ScoreInput extends Signals {
	round: string | null;
	fundedAt: Date | null;
}

const DAY = 86_400_000;

/**
 * Five rules, 100 points. Missing information earns half the points and shows as "unknown",
 * so a quiet website is not punished like a clear miss.
 */
export function calculateScore(
	s: ScoreInput,
	now: Date
): { score: number; reasons: ScoreReasonRow[] } {
	const reasons: ScoreReasonRow[] = [];
	let total = 0;
	const add = (points: number, max: number, text: string, fits: boolean | null) => {
		total += fits === null ? max / 2 : points;
		reasons.push({ text, fits });
	};

	// AI or SaaS fit, 30
	if (s.isAiProduct === true) add(30, 30, 'AI is part of the product', true);
	else if (s.isB2bSaas === true) add(15, 30, 'SaaS product, AI not mentioned', true);
	else if (s.isAiProduct === false && s.isB2bSaas === false)
		add(0, 30, 'Not an AI or SaaS product', false);
	else add(0, 30, 'Unknown: whether it is an AI or SaaS product', null);

	// Seed or Series A, 20
	if (s.round === 'Seed' || s.round === 'Series A' || s.round === 'Pre-Series A')
		add(20, 20, `${s.round} round`, true);
	else if (s.round === 'Pre-seed') add(15, 20, 'Pre-seed round', true);
	else if (s.round) add(0, 20, `${s.round} round, later than Series A`, false);
	else add(0, 20, 'Unknown: funding round', null);

	// Small team, 20
	if (s.teamSize === null) add(0, 20, 'Unknown: team size', null);
	else if (s.teamSize <= 50) add(20, 20, `Team of about ${s.teamSize}`, true);
	else if (s.teamSize <= 150)
		add(10, 20, `Team of about ${s.teamSize}, a founder may not reply`, false);
	else add(0, 20, `Team of about ${s.teamSize}, too big`, false);

	// Funded in the last 60 days, 20
	if (!s.fundedAt || s.fundedAt.getTime() > now.getTime() + DAY)
		add(0, 20, 'Unknown: funding date', null);
	else {
		const days = Math.max(0, Math.floor((now.getTime() - s.fundedAt.getTime()) / DAY));
		if (days <= 60) add(20, 20, `Funded ${days} ${days === 1 ? 'day' : 'days'} ago`, true);
		else add(0, 20, `Funded ${days} days ago, over 60`, false);
	}

	// Hiring or remote, 10
	if (s.hiring === true || s.remote === true) {
		const text = [s.hiring && 'hiring', s.remote && 'remote friendly'].filter(Boolean).join(', ');
		add(10, 10, text[0].toUpperCase() + text.slice(1), true);
	} else if (s.hiring === false && s.remote === false) add(0, 10, 'Not hiring, not remote', false);
	else add(0, 10, 'Unknown: hiring or remote', null);

	return { score: Math.round(total), reasons };
}
