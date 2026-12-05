export const FEEDBACK_NOTE_MAX = 4000;
export const AUTO_FEEDBACK_INTERVAL_MS = 90_000;

/** Give a changed note time to accumulate and space automatic calls from any request. */
export function nextAutomaticFeedbackAt(changedAt: number, lastRequestedAt: number): number {
	return Math.max(changedAt, lastRequestedAt) + AUTO_FEEDBACK_INTERVAL_MS;
}
