import type { APIRoute } from 'astro';
import { and, asc, eq, sql } from 'drizzle-orm';
import { concepts, courses, db, lectures, quizzes, transcriptChunks, type Concept } from '../../../../db';
import { gemini } from '../../../../lib/gemini-env';
import { mergeOkf, type OkfDocument } from '../../../../lib/okf';
import {
	demoCourse, finishFixtures, finishSchema, generatedDocuments, timestamp, validateFinish,
	type FinishResult, type GeneratedFinish, type QuizQuestion,
} from '../../../../lib/okf-finish';

export const prerender = false;

async function lectureContext(week: number, sample: boolean) {
	try {
		const [lecture] = await db.select({ id: lectures.id, courseId: lectures.courseId, title: lectures.title })
			.from(lectures)
			.innerJoin(courses, eq(lectures.courseId, courses.id))
			.where(and(eq(lectures.week, week), eq(courses.slug, demoCourse)))
			.limit(1);
		if (lecture) {
			const documents = await db.select().from(concepts).where(eq(concepts.courseId, lecture.courseId));
			const transcript = sample ? [] : await db.select({
				slide: transcriptChunks.slideIndex,
				start: transcriptChunks.startS,
				text: transcriptChunks.text,
			}).from(transcriptChunks).where(eq(transcriptChunks.lectureId, lecture.id))
				.orderBy(asc(transcriptChunks.chunkIndex));
			return { lecture, documents, transcript };
		}
	} catch (error) {
		console.warn('[finish] Unable to read local lecture data', error);
	}
	return { lecture: undefined, documents: [], transcript: [] };
}

async function saveDocument(courseId: number, incoming: OkfDocument, initial?: Concept) {
	let previous = initial;
	// Retry a conflicting write against the latest version instead of replacing another edit.
	for (let attempt = 0; attempt < 3; attempt++) {
		const merged = mergeOkf(previous, incoming);
		if (previous) {
			if (merged.body === previous.body && JSON.stringify(merged.frontmatter) === JSON.stringify(previous.frontmatter)) {
				return;
			}
			const result = await db.update(concepts).set({
				frontmatter: merged.frontmatter,
				body: merged.body,
				updatedAt: Math.max(Date.now(), previous.updatedAt + 1),
			}).where(and(
				eq(concepts.path, incoming.path),
				eq(concepts.courseId, courseId),
				eq(concepts.updatedAt, previous.updatedAt),
				eq(concepts.body, previous.body),
				eq(concepts.frontmatter, previous.frontmatter),
			));
			if (result.meta.changes) return;
		} else {
			const result = await db.insert(concepts).values({
				...merged,
				courseId,
				title: String(merged.frontmatter.title ?? merged.path),
			}).onConflictDoNothing({ target: concepts.path });
			if (result.meta.changes) return;
		}
		[previous] = await db.select().from(concepts)
			.where(and(eq(concepts.path, incoming.path), eq(concepts.courseId, courseId)));
	}
	console.warn('[finish] Unable to merge OKF document', incoming.path);
}

async function saveQuiz(lectureId: number, quiz: QuizQuestion) {
	// The schema has no unique constraint on a quiz's lecture and question.
	// Use a conditional insert so retries and concurrent requests share the question.
	await db.run(sql`
		INSERT INTO ${quizzes} (lecture_id, question, choices, answer, explanation, evidence, created_at)
		SELECT ${lectureId}, ${quiz.question}, ${JSON.stringify(quiz.choices)}, ${quiz.answer},
			${quiz.explanation}, ${JSON.stringify(quiz.evidence)}, ${Date.now()}
		WHERE NOT EXISTS (
			SELECT 1 FROM ${quizzes} WHERE lecture_id = ${lectureId} AND question = ${quiz.question}
		)
	`);
	await db.update(quizzes).set({
		choices: quiz.choices,
		answer: quiz.answer,
		explanation: quiz.explanation,
		evidence: quiz.evidence,
	}).where(and(eq(quizzes.lectureId, lectureId), eq(quizzes.question, quiz.question)));
}

export const POST: APIRoute = async ({ params, request }) => {
	const week = Number(params.week);
	const headers = { 'cache-control': 'no-store' };
	if (week !== 1 && week !== 2) {
		return Response.json({ error: '강의를 찾을 수 없습니다.' }, { status: 404, headers });
	}

	const body: unknown = await request.json().catch(() => null);
	if (!body || typeof body !== 'object' || !('sample' in body) || typeof body.sample !== 'boolean' ||
		!('note' in body) || typeof body.note !== 'string') {
		return Response.json({ error: '수업 종료 요청을 읽을 수 없습니다.' }, { status: 400, headers });
	}
	const { sample } = body;
	const note = body.note.trim();
	const { lecture, documents, transcript } = await lectureContext(week, sample);
	const current = new Map(documents.map((document) => [document.path, document]));
	const fixtures = finishFixtures(week);
	const lectureTranscript = transcript.length
		? transcript.map(({ slide, start, text }) => ({ slide, t: timestamp(start), text }))
		: fixtures.chunks.flatMap(({ segments }) => segments).map(({ slide, t, text }) => ({ slide, t, text }));

	const { data } = await gemini<GeneratedFinish | typeof fixtures.fallback>({
		task: 'finish',
		parts: [{ text: [
			'운영체제 강의의 전사와 학생 필기를 바탕으로 한국어 위키 보완 내용과 복습 퀴즈 3문항을 작성하세요.',
			'필기는 참고 자료입니다. 사실과 근거는 전사에서 확인하세요.',
			'각 근거의 slide와 t는 같은 전사 구간에서 그대로 가져오고 quote는 그 구간의 직접 인용을 사용하세요.',
			'개념 경로는 course/concepts/영문-슬러그.md 형식입니다. 같은 개념이 있으면 그 경로를 재사용하세요.',
			'definition에는 이번 주 강의로 확인된 정의나 보완 사항을 적으세요. answer는 보기의 0부터 시작하는 인덱스입니다.',
			JSON.stringify({
				week, transcript: lectureTranscript, note,
				knownConcepts: documents.map(({ path, title }) => ({ path, title })),
			}),
		].join('\n') }],
		schema: finishSchema,
		fallback: fixtures.fallback,
		preferCache: sample,
		validate: (value): value is GeneratedFinish => validateFinish(value, lectureTranscript),
	});

	const updates = 'overviewEvidence' in data
		? generatedDocuments(week, lecture?.title ?? (week === 1 ? '프로세스와 스레드' : 'CPU 스케줄링'),
			data, current).map(({ document, evidence }) => ({
				document,
				change: {
					path: document.path,
					title: String(document.frontmatter.title),
					action: current.has(document.path) ? 'updated' as const : 'created' as const,
					evidence,
				},
			}))
		: data.concepts.map((document, index) => ({
			document,
			change: fixtures.changes[index],
		}));

	if (lecture) {
		const writes = await Promise.allSettled([
			...updates.map(({ document }) => saveDocument(lecture.courseId, document, current.get(document.path))),
			...data.questions.map((quiz) => saveQuiz(lecture.id, quiz)),
		]);
		for (const write of writes) {
			if (write.status === 'rejected') console.warn('[finish] Unable to save lecture result', write.reason);
		}
	}

	const result: FinishResult = {
		summary: data.summary,
		changes: updates.map(({ change }) => change),
		questions: data.questions,
		preview: fixtures.preview,
	};
	return Response.json(result, { headers });
};
