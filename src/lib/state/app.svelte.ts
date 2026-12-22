// Client-side app state for Phase 1. Every count in the UI is derived from here, never hardcoded.
// shortcut: module-level state is shared across SSR requests; safe only because nothing mutates it
// on the server and the app is single-user. Phase 2 moves decisions into the database.
import { drafts, sentLog, settings, startups } from '#lib/sample-data/index.js';
import type { Decision, Startup } from '#lib/types/index.js';
import { nextUndecided, sendsLeft, tally } from '#lib/today.js';

class AppState {
	decisions = $state<Record<string, Decision>>({});
	/** Decided ids, latest last, so Undo can walk back one at a time. */
	history = $state<string[]>([]);
	/** Draft ids sent (or logged in dry run) during this session. */
	sentDraftIds = $state<string[]>([]);
	sentAts = $state<string[]>(sentLog.map((s) => s.sentAt));

	// Highest score first, so Up next, the arrows and "next after a decision" share one order.
	readonly newStartups: Startup[] = startups
		.filter((s) => s.status === 'new')
		.sort((a, b) => b.score - a.score);

	undecided = $derived(this.newStartups.filter((s) => !this.decisions[s.id]));
	decided = $derived(
		this.history
			.map((id) => this.newStartups.find((s) => s.id === id))
			.filter((s): s is Startup => s !== undefined)
	);
	counts = $derived(tally(this.decisions));
	draftsWaiting = $derived(drafts.filter((d) => !this.sentDraftIds.includes(d.id)).length);
	sendsLeft = $derived(sendsLeft(settings.dailyLimit, this.sentAts, new Date()));
	lastDecided = $derived(this.history.at(-1) ?? null);

	/** Records a decision and returns the id to focus next (null when all are decided). */
	decide(id: string, decision: Decision): string | null {
		if (this.decisions[id]) return id;
		this.decisions[id] = decision;
		this.history.push(id);
		return nextUndecided(
			this.newStartups.map((s) => s.id),
			(x) => x in this.decisions,
			id
		);
	}

	/** Reverts the latest decision and returns its id so the screen can focus it. */
	undo(): string | null {
		const id = this.history.pop();
		if (!id) return null;
		delete this.decisions[id];
		return id;
	}
}

export const app = new AppState();
export { settings };
