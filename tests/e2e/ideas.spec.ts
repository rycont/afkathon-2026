import { expect, test } from '@playwright/test';
import {
	API_PATH,
	fetchIdeas,
	sameOriginHeaders,
	submitIdeaForm,
	trackConsoleErrors,
	uniqueSuffix,
	type Idea,
} from './helpers';

// Everything here talks to the built Worker from `npm run preview` and its
// local D1 database. Nothing is mocked: rows written in one step are read back
// through a different path (page render vs. JSON API) in the next.

test.describe('아이디어 보드', () => {
	test('보드가 폼과 목록을 렌더링하고 콘솔 오류가 없다', async ({ page }) => {
		const consoleErrors = trackConsoleErrors(page);

		const response = await page.goto('/');
		expect(response?.status()).toBe(200);

		await expect(page.getByTestId('idea-form')).toBeVisible();
		await expect(page.getByTestId('idea-title-input')).toBeVisible();
		await expect(page.getByTestId('idea-notes-input')).toBeVisible();
		await expect(page.getByTestId('idea-submit-button')).toBeVisible();
		await expect(page.getByTestId('idea-list')).toBeAttached();
		await expect(page.getByTestId('sample-data-button')).toBeVisible();

		// The judge bot finds inputs by placeholder only (AGENTS.md).
		await expect(page.getByTestId('idea-title-input')).toHaveAttribute('placeholder', /\S/);
		await expect(page.getByTestId('idea-notes-input')).toHaveAttribute('placeholder', /\S/);

		await page.waitForLoadState('networkidle');
		expect(consoleErrors, 'browser console errors').toEqual([]);
	});

	test('폼으로 저장한 제목과 메모가 목록과 GET /api/ideas에 나타난다', async ({
		page,
		request,
		browser,
	}) => {
		const suffix = uniqueSuffix();
		const title = `강의 복습 타이머 ${suffix}`;
		const notes = `수업이 끝나면 10분 복습 알림을 보낸다 ${suffix}`;

		const before = await fetchIdeas(request);
		expect(before.some((idea) => idea.title === title)).toBe(false);

		await page.goto('/');
		await submitIdeaForm(page, title, notes);

		// 1) The redirected page lists the new idea right away.
		const item = page.getByTestId('idea-item').filter({ hasText: title });
		await expect(item).toHaveCount(1);
		await expect(item).toBeVisible();
		await expect(item).toContainText(notes);

		// 2) The JSON API returns the same row with the shared field names.
		const after = await fetchIdeas(request);
		expect(after.length).toBe(before.length + 1);
		const saved = after.find((idea) => idea.title === title);
		expect(saved, 'saved idea in GET /api/ideas').toBeDefined();
		expect(saved).toMatchObject({ title, notes });
		expect(Number.isInteger(saved!.id)).toBe(true);
		expect(before.map((idea) => idea.id)).not.toContain(saved!.id);
		expect(typeof saved!.createdAt).toBe('number');
		expect(Math.abs(Date.now() - saved!.createdAt)).toBeLessThan(5 * 60 * 1000);

		// 3) A brand-new browser context (no shared page state) still sees it:
		//    the row lives in D1, not in memory of the page that wrote it.
		const freshContext = await browser.newContext();
		try {
			const freshPage = await freshContext.newPage();
			await freshPage.goto('/');
			await expect(freshPage.getByTestId('idea-item').filter({ hasText: title })).toHaveCount(1);
		} finally {
			await freshContext.close();
		}
	});

	test('JSON POST는 201과 저장된 아이디어를 돌려주고 보드에 보인다', async ({
		page,
		request,
		baseURL,
	}) => {
		const suffix = uniqueSuffix();
		const title = `주간 회고 템플릿 ${suffix}`;
		const notes = `금요일마다 배운 점 세 가지를 적는다 ${suffix}`;

		const response = await request.post(API_PATH, {
			headers: sameOriginHeaders(baseURL),
			data: { title, notes },
		});
		expect(response.status()).toBe(201);
		const created = ((await response.json()) as { data: Idea }).data;
		expect(created).toMatchObject({ title, notes });
		expect(Number.isInteger(created.id)).toBe(true);
		expect(typeof created.createdAt).toBe('number');

		// Written through the API, read back through the API and the page.
		const ideas = await fetchIdeas(request);
		expect(ideas.find((idea) => idea.id === created.id)).toMatchObject({ title, notes });

		await page.goto('/');
		const item = page.getByTestId('idea-item').filter({ hasText: title });
		await expect(item).toHaveCount(1);
		await expect(item).toContainText(notes);
	});

	test('메모 없이 제목만 보내도 저장되고 notes는 비어 있다', async ({ request, baseURL }) => {
		const title = `읽을 논문 목록 ${uniqueSuffix()}`;

		const response = await request.post(API_PATH, {
			headers: sameOriginHeaders(baseURL),
			data: { title },
		});
		expect(response.status()).toBe(201);

		const saved = (await fetchIdeas(request)).find((idea) => idea.title === title);
		expect(saved, 'saved idea in GET /api/ideas').toBeDefined();
		expect(saved!.notes ?? '').toBe('');
	});

	test('폼 POST는 303으로 /에 리다이렉트한다', async ({ request, baseURL }) => {
		const title = `과제 마감 알림 ${uniqueSuffix()}`;

		const response = await request.post(API_PATH, {
			headers: sameOriginHeaders(baseURL),
			form: { title, notes: '마감 하루 전에 알려 준다' },
			maxRedirects: 0,
		});
		expect(response.status()).toBe(303);
		const location = response.headers()['location'] ?? '';
		expect(new URL(location, baseURL).pathname).toBe('/');

		expect((await fetchIdeas(request)).some((idea) => idea.title === title)).toBe(true);
	});

	test('제목이 없는 요청은 400 TITLE_REQUIRED이고 아무것도 저장하지 않는다', async ({
		request,
		baseURL,
	}) => {
		const headers = sameOriginHeaders(baseURL);
		const marker = `제목 없이 보낸 메모 ${uniqueSuffix()}`;
		const before = await fetchIdeas(request);

		const attempts = [
			{ name: 'JSON, 빈 제목', options: { data: { title: '', notes: marker } } },
			{ name: 'JSON, 공백 제목', options: { data: { title: '   ', notes: marker } } },
			{ name: 'JSON, 제목 필드 없음', options: { data: { notes: marker } } },
			{ name: '폼, 빈 제목', options: { form: { title: '', notes: marker } } },
		];

		for (const attempt of attempts) {
			const response = await request.post(API_PATH, {
				headers,
				maxRedirects: 0,
				...attempt.options,
			});
			expect(response.status(), attempt.name).toBe(400);
			const body = (await response.json()) as { error: { code: string; message: string } };
			expect(body.error.code, attempt.name).toBe('TITLE_REQUIRED');
			expect(body.error.message, attempt.name).toMatch(/\S/);
		}

		const after = await fetchIdeas(request);
		expect(after.length).toBe(before.length);
		expect(after.some((idea) => idea.notes === marker)).toBe(false);
	});
});
