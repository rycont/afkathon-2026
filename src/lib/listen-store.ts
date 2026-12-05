import { sql, type SQL } from 'drizzle-orm';
import type { ListenChunk } from './listen.ts';

type Database = { get<T>(query: SQL): T | undefined | Promise<T | undefined> };

export type RecordingRun = { baseIndex: number; runStartedAt: number | null };

export async function reserveRecording(db: Database, lectureId: number): Promise<RecordingRun | undefined> {
	// Reserve the first index in a single SQLite write, so simultaneous starts
	// cannot get the same index. The empty row is filled only by this recording.
	return db.get<RecordingRun>(sql`
		INSERT INTO transcript_chunks (lecture_id, chunk_index, start_s, end_s, text, created_at)
		SELECT ${lectureId}, COALESCE(MAX(chunk_index) + 1, 0), 0, 0, '',
			MAX(${Date.now()}, COALESCE(MAX(created_at) + 1, 0))
		FROM transcript_chunks WHERE lecture_id = ${lectureId}
		RETURNING chunk_index AS baseIndex, created_at AS runStartedAt
	`);
}

export async function storedChunk(db: Database, lectureId: number, run: RecordingRun, index: number) {
	return db.get<ListenChunk>(sql`
		SELECT chunk_index AS "index", start_s AS start, end_s AS "end", text, slide_index AS slide
		FROM transcript_chunks
		WHERE lecture_id = ${lectureId} AND created_at = ${run.runStartedAt}
			AND chunk_index = ${index} AND chunk_index >= ${run.baseIndex} AND end_s > 0
	`);
}

export async function storeChunk(db: Database, lectureId: number, run: RecordingRun, chunk: ListenChunk): Promise<boolean> {
	// An older run may still finish transcribing, but it cannot write into
	// indices at or beyond a newer recording's reservation.
	const row = await db.get<{ chunk_index: number }>(sql`
		INSERT INTO transcript_chunks (lecture_id, chunk_index, start_s, end_s, text, slide_index, created_at)
		SELECT ${lectureId}, ${chunk.index}, ${chunk.start}, ${chunk.end}, ${chunk.text}, ${chunk.slide}, ${run.runStartedAt}
		WHERE ${chunk.index} >= ${run.baseIndex}
			AND EXISTS (
				SELECT 1 FROM transcript_chunks
				WHERE lecture_id = ${lectureId} AND chunk_index = ${run.baseIndex} AND created_at = ${run.runStartedAt}
			)
			AND NOT EXISTS (
				SELECT 1 FROM transcript_chunks
				WHERE lecture_id = ${lectureId} AND chunk_index > ${run.baseIndex}
					AND created_at <> ${run.runStartedAt} AND chunk_index <= ${chunk.index}
			)
		ON CONFLICT (lecture_id, chunk_index) DO UPDATE SET
			start_s = excluded.start_s, end_s = excluded.end_s, text = excluded.text, slide_index = excluded.slide_index
		WHERE transcript_chunks.chunk_index = ${run.baseIndex} AND transcript_chunks.end_s = 0
			AND transcript_chunks.created_at = excluded.created_at
		RETURNING chunk_index
	`);
	return row !== undefined;
}
