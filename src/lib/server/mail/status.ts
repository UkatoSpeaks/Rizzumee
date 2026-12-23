// The email status machine. Only lib/server/mail and lib/server/pipeline change status.
// Rizzume never sends: "sent" means the user said they sent it from their own Gmail.
import type { EmailStatus } from '#lib/server/db/schema.js';

/** The Track replies columns. The user moves cards between them by hand, in any direction. */
export const TRACK_STATUSES = ['sent', 'replied', 'interview', 'closed', 'bounced'] as const;
export type TrackStatus = (typeof TRACK_STATUSES)[number];

const isTrack = (s: EmailStatus): s is TrackStatus =>
	(TRACK_STATUSES as readonly string[]).includes(s);

export class StatusError extends Error {}

export function canMove(from: EmailStatus, to: EmailStatus): boolean {
	if (from === to) return false;
	// rejected -> draft is the Undo after Reject on Check emails.
	if (from === 'draft') return to === 'rejected' || to === 'sent';
	if (from === 'rejected') return to === 'draft';
	return isTrack(from) && isTrack(to);
}

export function assertMove(from: EmailStatus, to: EmailStatus): void {
	if (!canMove(from, to)) throw new StatusError(`An email that is ${from} cannot become ${to}.`);
}

export const FOLLOW_UP_AFTER_DAYS = 5;

/** True when a sent email has waited long enough for "Any reply?". Replies and bounces stop it. */
export function followUpDue(
	e: { status: EmailStatus; type: 'first' | 'follow_up'; sentAt: Date | null },
	hasFollowUp: boolean,
	now: Date
): boolean {
	return (
		e.type === 'first' &&
		e.status === 'sent' &&
		!hasFollowUp &&
		e.sentAt !== null &&
		now.getTime() - e.sentAt.getTime() >= FOLLOW_UP_AFTER_DAYS * 86_400_000
	);
}
