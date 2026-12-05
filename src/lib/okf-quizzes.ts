import { eq } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { quizzes } from '../db/schema.ts';

type Question = Pick<typeof quizzes.$inferInsert, 'question' | 'choices' | 'answer' | 'explanation' | 'evidence'>;

export async function replaceLectureQuizzes(db: DrizzleD1Database, lectureId: number, questions: Question[]) {
	if (questions.length !== 3) throw new Error('Expected three review questions');
	await db.batch([
		db.delete(quizzes).where(eq(quizzes.lectureId, lectureId)),
		db.insert(quizzes).values(questions.map(({ question, choices, answer, explanation, evidence }) => ({
			lectureId, question, choices, answer, explanation, evidence,
		}))),
	]);
}
