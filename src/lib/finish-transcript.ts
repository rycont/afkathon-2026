// #39: transcript for finishing a recorded lecture (`sample: false`). Only the latest recording run
// counts: empty reservation rows (text '', end_s 0) and seeded sample chunks are left out.
import { sql, type SQL } from 'drizzle-orm';

type Database = { all<T>(query: SQL): T[] | Promise<T[]> };
export type RecordedLine = { slide: number | null; start: number; text: string };

export async function recordedTranscript(
	db: Database,
	lectureId: number,
	sampleTexts: ReadonlySet<string>,
): Promise<RecordedLine[]> {
	// A run's rows share created_at (= RecordingRun.runStartedAt); the newest run has the largest one.
	const rows = await db.all<RecordedLine>(sql`
		SELECT slide_index AS slide, start_s AS start, text FROM transcript_chunks
		WHERE lecture_id = ${lectureId} AND text <> '' AND end_s > 0
			AND created_at = (SELECT MAX(created_at) FROM transcript_chunks WHERE lecture_id = ${lectureId})
		ORDER BY chunk_index
	`);
	return rows.filter((row) => !sampleTexts.has(row.text));
}
