import type { APIRoute } from 'astro';
import { count, desc } from 'drizzle-orm';
import { db, ideas } from '../../db';
import { pickSampleIdea } from '../../components/sample-ideas';

export const prerender = false;

const TITLE_MAX = 120;
const NOTES_MAX = 2000;
const LIST_LIMIT = 100;

function json(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
	});
}

function fail(status: number, code: string, message: string): Response {
	return json({ error: { code, message } }, status);
}

function asText(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

export const GET: APIRoute = async () => {
	const data = await db
		.select()
		.from(ideas)
		.orderBy(desc(ideas.createdAt), desc(ideas.id))
		.limit(LIST_LIMIT);
	return json({ data });
};

export const POST: APIRoute = async ({ request, redirect }) => {
	const contentType = request.headers.get('content-type') ?? '';
	const isJson = contentType.includes('application/json');

	let title = '';
	let notes = '';
	let wantsSample = false;

	if (isJson) {
		let body: unknown;
		try {
			body = await request.json();
		} catch {
			return fail(400, 'INVALID_JSON', '요청 본문이 올바른 JSON 형식이 아닙니다.');
		}
		const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
		title = asText(record.title);
		notes = asText(record.notes);
	} else {
		let form: FormData;
		try {
			form = await request.formData();
		} catch {
			return fail(400, 'INVALID_FORM', '요청 본문을 읽을 수 없습니다. 제목을 입력해 다시 시도해 주세요.');
		}
		title = asText(form.get('title'));
		notes = asText(form.get('notes'));
		wantsSample = asText(form.get('sample')) === '1';
	}

	// The sample button works without JavaScript too: it posts `sample=1` alone.
	if (!title && wantsSample) {
		const [row] = await db.select({ total: count() }).from(ideas);
		const sample = pickSampleIdea(row?.total ?? 0);
		title = sample.title;
		notes = sample.notes;
	}

	if (!title) {
		return fail(400, 'TITLE_REQUIRED', '제목을 입력해 주세요.');
	}
	if (title.length > TITLE_MAX) {
		return fail(400, 'TITLE_TOO_LONG', `제목은 ${TITLE_MAX}자 이내로 입력해 주세요.`);
	}
	if (notes.length > NOTES_MAX) {
		return fail(400, 'NOTES_TOO_LONG', `메모는 ${NOTES_MAX}자 이내로 입력해 주세요.`);
	}

	const [idea] = await db
		.insert(ideas)
		.values({ title, notes: notes || null })
		.returning();

	if (isJson) {
		return json({ data: idea }, 201);
	}
	return redirect('/', 303);
};
