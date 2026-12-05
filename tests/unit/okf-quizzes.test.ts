import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { test } from 'node:test';
import { drizzle } from 'drizzle-orm/d1';
import { replaceLectureQuizzes } from '../../src/lib/okf-quizzes.ts';

test('replacing reworded quiz questions stores exactly one set for the lecture', async () => {
	using sqlite = new DatabaseSync(':memory:');
	sqlite.exec(readFileSync(new URL('../../drizzle/d1/20261205062609_study_partner_schema.sql', import.meta.url), 'utf8'));
	sqlite.exec(`
		INSERT INTO courses (id, slug, title, created_at) VALUES (1, 'os', '운영체제', 0);
		INSERT INTO lectures (id, course_id, week, title, slides_path, created_at) VALUES
			(1, 1, 1, '프로세스', '/sample/week01', 0),
			(2, 1, 2, '스케줄링', '/sample/week02', 0);
	`);

	// Execute the real Drizzle statements through a local SQLite implementation of D1 batch.
	let batches = 0;
	const binding = {
		prepare(sql: string) {
			return { bind: (...values: SQLInputValue[]) => () => sqlite.prepare(sql).run(...values) };
		},
		async batch(statements: (() => unknown)[]) {
			batches++;
			sqlite.exec('BEGIN');
			try {
				const results = statements.map((execute) => execute());
				sqlite.exec('COMMIT');
				return results;
			} catch (error) {
				sqlite.exec('ROLLBACK');
				throw error;
			}
		},
	} as unknown as D1Database;
	const db = drizzle(binding);
	const questions = (start: number) => [start, start + 1, start + 2].map((number) => ({
		id: `sample-q${number}`,
		question: `복습 문항 ${number}`,
		choices: ['준비', '대기'],
		answer: 0,
	}));
	await replaceLectureQuizzes(db, 2, questions(7));
	await replaceLectureQuizzes(db, 1, questions(1));
	await replaceLectureQuizzes(db, 1, questions(4));
	assert.equal(batches, 3);

	const stored = (lectureId: number) =>
		sqlite.prepare('SELECT question FROM quizzes WHERE lecture_id = ? ORDER BY id').all(lectureId);
	assert.deepEqual(stored(1).map(({ question }) => question), questions(4).map(({ question }) => question));
	assert.equal(stored(2).length, 3);
});
