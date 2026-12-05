import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { drizzle } from 'drizzle-orm/node-sqlite';
import { recordedTranscript } from '../../src/lib/finish-transcript.ts';
import { reserveRecording, storeChunk } from '../../src/lib/listen-store.ts';

test('finish transcript keeps only the latest recording run without empty or sample rows (#39)', async () => {
	using sqlite = new DatabaseSync(':memory:');
	sqlite.exec(readFileSync(new URL('../../drizzle/d1/20261205062609_study_partner_schema.sql', import.meta.url), 'utf8'));
	sqlite.exec(`
		INSERT INTO courses (id, slug, title, created_at) VALUES (1, 'os', '운영체제', 1);
		INSERT INTO lectures (id, course_id, week, title, slides_path, created_at) VALUES (1, 1, 1, '프로세스와 스레드', '/sample/week01/', 1);
		INSERT INTO transcript_chunks (lecture_id, chunk_index, start_s, end_s, text, slide_index, created_at)
		VALUES (1, 0, 0, 30, '예시 첫 구간', 2, 1), (1, 1, 28, 58, '예시 둘째 구간', 5, 1);
	`);
	const db = drizzle({ client: sqlite });
	const sampleTexts = new Set(['예시 첫 구간', '예시 둘째 구간']);

	// Seed only: sample chunks are excluded.
	assert.deepEqual(await recordedTranscript(db, 1, sampleTexts), []);

	const first = (await reserveRecording(db, 1))!;
	await storeChunk(db, 1, first, { index: first.baseIndex, start: 0, end: 30, slide: 2, text: '첫 녹음' });
	// A new run with only its empty reservation row yields nothing, not the older run.
	await new Promise((resolve) => setTimeout(resolve, 2));
	const second = (await reserveRecording(db, 1))!;
	assert.deepEqual(await recordedTranscript(db, 1, sampleTexts), []);

	await storeChunk(db, 1, second, { index: second.baseIndex, start: 0, end: 30, slide: 3, text: '둘째 녹음 A' });
	await storeChunk(db, 1, second, { index: second.baseIndex + 1, start: 28, end: 50, slide: 4, text: '둘째 녹음 B' });
	assert.deepEqual(
		(await recordedTranscript(db, 1, sampleTexts)).map((row) => ({ ...row })),
		[{ slide: 3, start: 0, text: '둘째 녹음 A' }, { slide: 4, start: 28, text: '둘째 녹음 B' }],
	);
});
