export const FEEDBACK_NOTE_MAX = 4000;
export const AUTO_FEEDBACK_INTERVAL_MS = 90_000;
/** New transcribed chunks (~30 s each) that make the lecture worth another automatic review. */
export const AUTO_FEEDBACK_CHUNKS = 3;
/** Fired on `document` by LectureListen when a live chunk has been transcribed. */
export const CHUNK_TRANSCRIBED_EVENT = 'lecture:chunk';
/** Fired on `document` by LectureListen when a new recording starts and the transcript is cleared. */
export const RECORDING_STARTED_EVENT = 'lecture:recording-start';

/** Give a changed note time to accumulate and space automatic calls from any request. */
export function nextAutomaticFeedbackAt(changedAt: number, lastRequestedAt: number): number {
	return Math.max(changedAt, lastRequestedAt) + AUTO_FEEDBACK_INTERVAL_MS;
}

/** Lecture progress has already accumulated: review now, but never sooner than the interval allows. */
export function nextProgressFeedbackAt(progressAt: number, lastRequestedAt: number): number {
	return Math.max(progressAt, lastRequestedAt + AUTO_FEEDBACK_INTERVAL_MS);
}
