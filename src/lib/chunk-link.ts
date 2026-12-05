import { CHUNK_STEP_SECONDS } from './listen.ts';

/** Transcript chunk index for an `mm:ss` timestamp, clamped to chunks that exist (#42). */
export function chunkIndexAt(t: string, lastIndex: number): number {
	const [minutes = 0, seconds = 0] = t.split(':').map(Number);
	const index = Math.floor((minutes * 60 + seconds) / CHUNK_STEP_SECONDS);
	return Math.max(0, Math.min(Number.isFinite(index) ? index : 0, lastIndex));
}
