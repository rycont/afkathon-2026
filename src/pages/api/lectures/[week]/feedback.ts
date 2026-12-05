import type { APIRoute } from 'astro';
import { and, eq } from 'drizzle-orm';
import { courses, db, feedback, lectures, notes } from '../../../../db';
import {
	feedbackExampleNote,
	feedbackOptions,
	isFeedbackExampleNote,
	linkFeedback,
	parseFeedbackTranscript,
	parseFeedbackWeek,
	type FeedbackWeek,
	type LinkedFeedbackItem,
} from '../../../../lib/feedback';
import { FeedbackBodyTooLarge, readFeedbackBody } from '../../../../lib/feedback-request';
import { FEEDBACK_NOTE_MAX } from '../../../../lib/feedback-timing';
import { gemini } from '../../../../lib/gemini-env';

export const prerender = false;

function json(body: unknown, status = 200): Response {
	return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

async function saveFeedback(week: FeedbackWeek, note: string, items: LinkedFeedbackItem[]): Promise<void> {
	try {
		const [lecture] = await db.select({ id: lectures.id })
			.from(lectures)
			.innerJoin(courses, eq(lectures.courseId, courses.id))
			.where(and(eq(lectures.week, week), eq(courses.slug, 'os')))
			.limit(1);
		if (!lecture) return;

		const [savedNote] = await db.insert(notes)
			.values({ lectureId: lecture.id, content: note })
			.returning({ id: notes.id });
		if (!savedNote || items.length === 0) return;

		await db.insert(feedback).values(items.map((item) => {
			const evidence = item.evidence.map(({ week, slide, t, quote }) => ({ week, slide, t, quote }));
			const primary = evidence.find((citation) => citation.t !== undefined);
			const [minutes, seconds] = primary?.t?.split(':').map(Number) ?? [];
			return {
				noteId: savedNote.id,
				kind: item.type,
				title: item.title,
				message: item.message,
				slideIndex: primary?.slide,
				timestampS: primary ? minutes * 60 + seconds : null,
				evidenceQuote: primary?.quote,
				evidence,
			};
		}));
	} catch {
		console.warn('[feedback] Could not save note or feedback to D1');
	}
}

export const POST: APIRoute = async ({ params, request }) => {
	const week = parseFeedbackWeek(params.week);
	if (!week) return json({ error: '강의를 찾을 수 없어요.' }, 404);

	let body: unknown;
	try {
		body = await readFeedbackBody(request);
	} catch (error) {
		if (error instanceof FeedbackBodyTooLarge) {
			return json({ error: '필기와 강의 전사를 합친 길이가 너무 길어요. 한 번에 최대 16KB까지 보낼 수 있어요.' }, 413);
		}
		return json({ error: '필기 요청을 읽을 수 없어요.' }, 400);
	}
	if (!body || typeof body !== 'object' || !('note' in body) || typeof body.note !== 'string') {
		return json({ error: '필기를 입력해 주세요.' }, 400);
	}

	const note = body.note.trim();
	if (!note || note.length > FEEDBACK_NOTE_MAX) {
		return json({ error: `필기를 1자 이상 ${FEEDBACK_NOTE_MAX}자 이하로 입력해 주세요.` }, 400);
	}

	const sample = 'sample' in body && body.sample === true;
	const transcript = sample ? undefined : parseFeedbackTranscript('transcript' in body ? body.transcript : []);
	if (!sample && !transcript) return json({ error: '강의 전사를 읽을 수 없어요.' }, 400);

	const { data, source } = await gemini(feedbackOptions(week, note, sample, transcript));
	const cached = source === 'fallback';
	const items = linkFeedback(data.items, week, cached, cached ? undefined : transcript);
	await saveFeedback(week, note, items);
	// Cached feedback for any other note is labeled with the note it was actually written for.
	const exampleNote = cached && !isFeedbackExampleNote(week, note) ? feedbackExampleNote(week) : undefined;
	return json({ data: { items, exampleNote }, source });
};
