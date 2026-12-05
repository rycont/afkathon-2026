import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { drizzle } from 'drizzle-orm/node-sqlite';
import { reserveRecording, storeChunk, storedChunk } from '../../src/lib/listen-store.ts';

test('recording ranges preserve seeded rows and isolate sequential and overlapping runs', async () => {
	using sqlite = new DatabaseSync(':memory:');
	sqlite.exec(readFileSync(new URL('../../drizzle/d1/20261205062609_study_partner_schema.sql', import.meta.url), 'utf8'));
	sqlite.exec(`
		INSERT INTO courses (id, slug, title, created_at) VALUES (1, 'os', '운영체제', 1);
		INSERT INTO lectures (id, course_id, week, title, slides_path, created_at)
		VALUES (1, 1, 1, '프로세스와 스레드', '/sample/week01/', 1),
			(2, 1, 2, 'CPU 스케줄링', '/sample/week02/', 1);
		INSERT INTO transcript_chunks (lecture_id, chunk_index, start_s, end_s, text, slide_index, created_at)
		VALUES (1, 0, 0, 30, '예시 첫 구간', 2, 1), (1, 1, 28, 58, '예시 둘째 구간', 5, 1),
			(1, 2, 56, 83, '예시 셋째 구간', 6, 1);
	`);
	const db = drizzle({ client: sqlite });
	const selectSeed = sqlite.prepare('SELECT * FROM transcript_chunks WHERE lecture_id = 1 AND chunk_index < 3 ORDER BY chunk_index');
	const seeded = selectSeed.all();

	const first = (await reserveRecording(db, 1))!;
	assert.equal(first.baseIndex, 3);
	assert.equal((await reserveRecording(db, 2))?.baseIndex, 0);
	const firstChunk = { index: 3, start: 0, end: 30, slide: 2, text: '첫 녹음' };
	assert.equal(await storedChunk(db, 1, first, firstChunk.index), undefined);
	assert.equal(await storeChunk(db, 1, first, firstChunk), true);
	assert.equal(await storeChunk(db, 1, first, { ...firstChunk, text: '재시도' }), false);
	assert.equal(await storeChunk(db, 1, first, { ...firstChunk, index: 4, start: 28, end: 58 }), true);

	const second = (await reserveRecording(db, 1))!;
	assert.equal(second.baseIndex, 5);
	assert.equal(await storedChunk(db, 1, second, 4), undefined);
	assert.equal(await storeChunk(db, 1, first, { ...firstChunk, index: 5 }), false);
	assert.equal(await storeChunk(db, 1, first, { ...firstChunk, index: 6 }), false);
	const secondChunk = { index: 5, start: 0, end: 9, slide: 5, text: '둘째 녹음' };
	assert.equal(await storeChunk(db, 1, second, secondChunk), true);
	assert.deepEqual({ ...await storedChunk(db, 1, second, 5) }, secondChunk);
	assert.deepEqual({ ...await storedChunk(db, 1, first, 3) }, firstChunk);
	assert.equal(await storedChunk(db, 1, first, 5), undefined);
	assert.deepEqual(selectSeed.all(), seeded);
});
