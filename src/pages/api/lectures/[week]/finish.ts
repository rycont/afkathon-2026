import type { APIRoute } from 'astro';
import { and, eq } from 'drizzle-orm';
import { concepts, courses, db, lectures, type Concept } from '../../../../db';
import { recordedTranscript } from '../../../../lib/finish-transcript';
import { gemini } from '../../../../lib/gemini-env';
import { mergeOkfChange, type OkfDocument } from '../../../../lib/okf';
import {
	demoCourse, finishFixtures, finishSchema, generatedDocuments, nextWeekPreview, sampleBaseline, sampleChanges,
	timestamp, validateFinish, type FinishResult, type GeneratedFinish,
} from '../../../../lib/okf-finish';
import { replaceLectureQuizzes } from '../../../../lib/okf-quizzes';

export const prerender = false;

const MAX_REQUEST_BYTES = 16 * 1024;
const MAX_NOTE_LENGTH = 4_000;

class RequestTooLarge extends Error {}

async function readFinishPayload(request: Request): Promise<unknown> {
	if (Number(request.headers.get('content-length')) > MAX_REQUEST_BYTES) throw new RequestTooLarge();
	if (!request.body) return null;

	let bytes = 0;
	const limited = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
		transform(chunk, controller) {
			bytes += chunk.byteLength;
			if (bytes > MAX_REQUEST_BYTES) throw new RequestTooLarge();
			controller.enqueue(chunk);
		},
	}));
	return new Response(limited).json();
}

async function lectureContext(week: number) {
	try {
		const [lecture] = await db.select({ id: lectures.id, courseId: lectures.courseId, title: lectures.title })
			.from(lectures)
			.innerJoin(courses, eq(lectures.courseId, courses.id))
			.where(and(eq(lectures.week, week), eq(courses.slug, demoCourse)))
			.limit(1);
		if (lecture) {
			const documents = await db.select().from(concepts).where(eq(concepts.courseId, lecture.courseId));
			const sampleTexts = new Set(finishFixtures(week).chunks.map(({ text }) => text));
			const transcript = await recordedTranscript(db, lecture.id, sampleTexts);
			return { lecture, documents, transcript };
		}
	} catch (error) {
		console.warn('[finish] Unable to read local lecture data', error);
	}
	return { lecture: undefined, documents: [], transcript: [] };
}

async function saveDocument(
	courseId: number,
	incoming: OkfDocument,
	initial?: Concept,
): Promise<Pick<FinishResult['changes'][number], 'title' | 'action'>> {
	let previous = initial;
	// Retry a conflicting write against the latest version instead of replacing another edit.
	for (let attempt = 0; attempt < 3; attempt++) {
		const { merged, action } = mergeOkfChange(previous, incoming);
		if (previous) {
			if (action === 'unchanged') return { action, title: previous.title };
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
			if (result.meta.changes) return { action: 'refined', title: previous.title };
		} else {
			const title = String(merged.frontmatter.title ?? merged.path);
			const result = await db.insert(concepts).values({
				...merged,
				courseId,
				title,
			}).onConflictDoNothing({ target: concepts.path });
			if (result.meta.changes) return { action: 'created', title };
		}
		[previous] = await db.select().from(concepts)
			.where(and(eq(concepts.path, incoming.path), eq(concepts.courseId, courseId)));
	}
	throw new Error(`Unable to merge OKF document: ${incoming.path}`);
}

export const POST: APIRoute = async ({ params, request }) => {
	const week = Number(params.week);
	const headers = { 'cache-control': 'no-store' };
	if (week !== 1 && week !== 2) {
		return Response.json({ error: '강의를 찾을 수 없어요.' }, { status: 404, headers });
	}

	let body: unknown;
	try {
		body = await readFinishPayload(request);
	} catch (error) {
		if (error instanceof RequestTooLarge) {
			return Response.json({ error: '수업 종료 요청은 16KB 이내로 보내 주세요.' }, { status: 413, headers });
		}
		body = null;
	}
	if (!body || typeof body !== 'object' || !('sample' in body) || typeof body.sample !== 'boolean' ||
		!('note' in body) || typeof body.note !== 'string') {
		return Response.json({ error: '요청을 읽지 못했어요.' }, { status: 400, headers });
	}
	if (body.note.length > MAX_NOTE_LENGTH) {
		return Response.json({ error: '필기는 4,000자 이내로 줄여 주세요.' }, { status: 413, headers });
	}
	const { sample } = body;
	const note = body.note.trim();
	// The sample path never touches D1: it merges into a fixed baseline and stores nothing.
	const { lecture, documents, transcript } = sample
		? { lecture: undefined, documents: [], transcript: [] }
		: await lectureContext(week);
	// #77 A recorded lecture with nothing transcribed must not be written up from the sample transcript.
	if (!sample && transcript.length === 0) {
		return Response.json(
			{ error: '녹음된 강의 내용이 없어요. 수업을 녹음해 전사가 나온 뒤 다시 눌러 주세요.' },
			{ status: 422, headers },
		);
	}
	const current = new Map(documents.map((document) => [document.path, document]));
	const baseline = sample ? sampleBaseline(week) : undefined;
	const known: Map<string, OkfDocument> = baseline ?? current;
	const fixtures = finishFixtures(week);
	const lectureTranscript = transcript.length
		? transcript.map(({ slide, start, text }) => ({ slide, t: timestamp(start), text }))
		: fixtures.chunks.flatMap(({ segments }) => segments).map(({ slide, t, text }) => ({ slide, t, text }));

	const { data, source } = await gemini<GeneratedFinish | typeof fixtures.fallback>({
		task: 'finish',
		parts: [{ text: [
			'운영체제 강의의 전사와 학생 필기를 바탕으로 한국어 위키 보완 내용과 복습 퀴즈 3문항을 작성하세요.',
			'필기는 참고 자료입니다. 사실과 근거는 전사에서 확인하세요.',
			'각 근거의 slide와 t는 같은 전사 구간에서 그대로 가져오고 quote는 그 구간의 직접 인용을 사용하세요.',
			'개념 경로는 course/concepts/영문-슬러그.md 형식입니다. 같은 개념이 있으면 그 경로를 재사용하세요.',
			'definition에는 이번 주 강의로 확인된 정의나 보완 사항을 적으세요. answer는 보기의 0부터 시작하는 인덱스입니다.',
			JSON.stringify({
				week, transcript: lectureTranscript, note,
				knownConcepts: [...known.values()].map(({ path, frontmatter }) => ({ path, title: frontmatter.title ?? path })),
			}),
		].join('\n') }],
		schema: finishSchema,
		fallback: fixtures.fallback,
		preferCache: sample,
		// A recorded lecture needs more than the 8 s default to write up to 12 concepts and a quiz.
		timeoutMs: sample ? undefined : 25_000,
		validate: (value): value is GeneratedFinish => validateFinish(value, lectureTranscript),
	});
	// #39: never store the fixed sample wiki as the result of a recorded lecture.
	if (!sample && source === 'fallback') {
		return Response.json({ error: '위키를 업데이트하지 못했어요. 다시 시도해 주세요.' }, { status: 502, headers });
	}

	const updates = 'overviewEvidence' in data
		? generatedDocuments(week, lecture?.title ?? (week === 1 ? '프로세스와 스레드' : 'CPU 스케줄링'),
			data, known)
		: data.concepts.map((document) => ({
			document,
			evidence: fixtures.evidenceByPath.get(document.path) ?? [],
		}));

	const changes: FinishResult['changes'] = [];
	let saved = false;
	if (baseline) {
		changes.push(...sampleChanges(baseline, updates));
		saved = true;
	} else if (lecture) {
		const [wikiWrites, quizWrite] = await Promise.all([
			Promise.allSettled(updates.map(async ({ document, evidence }) => ({
				path: document.path,
				evidence,
				...await saveDocument(lecture.courseId, document, current.get(document.path)),
			}))),
			Promise.allSettled([replaceLectureQuizzes(db, lecture.id, data.questions)]),
		]);
		const writes = [...wikiWrites, ...quizWrite];
		saved = writes.every(({ status }) => status === 'fulfilled');
		for (const write of writes) {
			if (write.status === 'rejected') console.warn('[finish] Unable to save lecture result', write.reason);
		}
		for (const write of wikiWrites) {
			if (write.status === 'fulfilled') changes.push(write.value);
		}
	}

	const created = changes.filter(({ action }) => action === 'created').length;
	const refined = changes.filter(({ action }) => action === 'refined').length;
	let summary = '이번에는 위키를 저장하지 못했어요.';
	if (saved) {
		const counts = [
			created ? `${created}개 새로 추가` : '',
			refined ? `${refined}개 보완` : '',
		].filter(Boolean);
		summary = counts.length ? `위키 문서 ${counts.join(' · ')}` : '위키에 바뀐 내용이 없어요.';
	}
	const result: FinishResult = {
		saved,
		summary,
		changes,
		questions: data.questions,
		preview: nextWeekPreview(week, [...known.keys(), ...changes.map(({ path }) => path)]),
	};
	return Response.json(result, { headers });
};
