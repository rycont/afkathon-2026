import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db, lectures, slides } from '../../../../db';
import type { Part } from '../../../../lib/gemini';
import { gemini } from '../../../../lib/gemini-env';
import { samplePreviews } from '../../../../lib/preprocess-sample';

interface Preview {
	slide: number;
	keyConcepts: string[];
	previewQuestions: string[];
}

const nonemptyStrings = (value: unknown): value is string[] =>
	Array.isArray(value) && value.length > 0 &&
	value.every((item) => typeof item === 'string' && item.trim().length > 0);

function validPreviews(value: unknown, indexes: number[]): value is Preview[] {
	if (!Array.isArray(value) || value.length !== indexes.length) return false;
	return value.every((item, index) =>
		item !== null && typeof item === 'object' && item.slide === indexes[index] &&
		nonemptyStrings(item.keyConcepts) && nonemptyStrings(item.previewQuestions));
}

const schema = {
	type: 'ARRAY',
	items: {
		type: 'OBJECT',
		properties: {
			slide: { type: 'INTEGER' },
			keyConcepts: { type: 'ARRAY', items: { type: 'STRING' } },
			previewQuestions: { type: 'ARRAY', items: { type: 'STRING' } },
		},
		required: ['slide', 'keyConcepts', 'previewQuestions'],
	},
};

const MAX_PDF_BYTES = 8 * 1024 * 1024;

export const POST: APIRoute = async ({ params, request, url }) => {
	const id = Number(params.id);
	if (!Number.isSafeInteger(id) || id < 1) {
		return Response.json({ error: 'INVALID_LECTURE_ID' }, { status: 400 });
	}
	const [lecture] = await db.select().from(lectures).where(eq(lectures.id, id)).limit(1);
	if (!lecture) return Response.json({ error: 'LECTURE_NOT_FOUND' }, { status: 404 });

	const existing = await db.select().from(slides)
		.where(eq(slides.lectureId, id)).orderBy(slides.index);
	const sample = samplePreviews.find(({ path }) => path === lecture.slidesPath);
	const fallback = sample?.preview ?? existing.map((slide) => ({
		slide: slide.index,
		keyConcepts: slide.keyConcepts,
		previewQuestions: slide.previewQuestions,
	}));
	const indexes = sample?.preview.map(({ slide }) => slide) ?? existing.map(({ index }) => index);
	if (indexes.length === 0) {
		return Response.json({ error: 'NO_LECTURE_SLIDES' }, { status: 422 });
	}

	const parts: Part[] = [{
		text: '슬라이드 자료를 바탕으로 각 장의 핵심 개념과 예습 질문을 한국어로 작성하세요. ' +
			'자료에 있는 내용만 사용하고, 슬라이드 번호를 입력 순서대로 모두 반환하세요. ' +
			JSON.stringify({ slideNumbers: indexes }),
	}];
	if (request.headers.get('content-type')?.split(';')[0] === 'application/pdf') {
		if (Number(request.headers.get('content-length')) > MAX_PDF_BYTES) {
			return Response.json({ error: 'PDF_TOO_LARGE' }, { status: 413 });
		}
		const reader = request.body?.getReader();
		const chunks: Uint8Array[] = [];
		let size = 0;
		while (reader) {
			const { value, done } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > MAX_PDF_BYTES) {
				await reader.cancel();
				return Response.json({ error: 'PDF_TOO_LARGE' }, { status: 413 });
			}
			chunks.push(value);
		}
		const pdf = Buffer.concat(chunks);
		if (pdf.subarray(0, 5).toString() !== '%PDF-') {
			return Response.json({ error: 'INVALID_PDF' }, { status: 400 });
		}
		parts.push({ inlineData: { mimeType: 'application/pdf', data: pdf.toString('base64') } });
	} else if (sample) {
		parts.push({ text: JSON.stringify(sample.lecture.slides) });
	} else {
		return Response.json({ error: 'PDF_REQUIRED' }, { status: 415 });
	}

	const result = await gemini<Preview[]>({
		task: 'preprocess-lecture',
		parts,
		schema,
		fallback,
		preferCache: Boolean(sample) && url.searchParams.get('sample') === '1',
		validate: (value): value is Preview[] => validPreviews(value, indexes),
	});
	if (!validPreviews(result.data, indexes)) {
		return Response.json({ error: 'PREPROCESS_UNAVAILABLE' }, { status: 503 });
	}
	const [first, ...rest] = result.data.map((preview) => {
		const sampleSlide = sample?.preview.find(({ slide }) => slide === preview.slide);
		const storedSlide = existing.find(({ index }) => index === preview.slide);
		return db.insert(slides).values({
			lectureId: id,
			index: preview.slide,
			title: storedSlide?.title ?? sampleSlide?.title ?? `슬라이드 ${preview.slide}`,
			imagePath: storedSlide?.imagePath ??
				(sample ? `${sample.path}slide-${String(preview.slide).padStart(2, '0')}.svg` : null),
			keyConcepts: preview.keyConcepts,
			previewQuestions: preview.previewQuestions,
		}).onConflictDoUpdate({
			target: [slides.lectureId, slides.index],
			set: { keyConcepts: preview.keyConcepts, previewQuestions: preview.previewQuestions },
		});
	});
	if (first) await db.batch([first, ...rest]);

	return Response.json({ source: result.source, slides: result.data });
};
