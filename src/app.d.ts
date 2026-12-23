// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		interface PageData {
			/** Counts for the nav, from the root layout load. null when the database is down. */
			nav?: {
				toCheck: number;
				draftsWaiting: number;
				waitingReply: number;
				sendsLeft: number;
			} | null;
		}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
