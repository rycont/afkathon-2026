import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { sameOriginHeaders, trackConsoleErrors } from './helpers';
import type { FinishResult } from '../../src/lib/okf-finish';

async function courseWiki(request: APIRequestContext) {
	const response = await request.get('/api/courses/os/okf');
	expect(response.ok()).toBeTruthy();
	return (await response.json() as { files: { path: string; content: string }[] }).files;
}

async function finishLecture(page: Page) {
	await page.goto('/lecture/1?sample=1');
	const textarea = page.locator('[data-component="NoteFeedback"] textarea');
	let note = '';
	if (await textarea.count()) {
		const placeholder = await textarea.first().getAttribute('placeholder');
		expect(placeholder).toBeTruthy();
		note = '입출력이 끝나면 프로세스는 준비 상태로 돌아간다.';
		await page.getByPlaceholder(placeholder!, { exact: true }).fill(note);
	}

	const finish = page.locator('[data-component="FinishClass"]');
	const button = finish.getByRole('button', { name: '수업 종료 · 위키 업데이트' });
	const [response] = await Promise.all([
		page.waitForResponse((response) =>
			response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/lectures/1/finish'),
		button.click(),
	]);
	expect(response.request().postDataJSON()).toEqual({ note, sample: true });
	await expect(finish.getByRole('heading', { name: '과목 위키', exact: true })).toBeVisible();
	return { finish, data: await response.json() as FinishResult };
}

test('sample lecture finish shows wiki changes, three quizzes, and week 2 connections', async ({ page, request }) => {
	const errors = trackConsoleErrors(page);
	const { finish, data } = await finishLecture(page);
	await expect(finish.getByRole('link', { name: '과목 위키 열기' })).toHaveAttribute('href', '/courses/os/wiki');
	const processLink = finish.getByRole('link', { name: '프로세스', exact: true });
	// The sample path merges into a fixed baseline, so it never depends on D1 writes.
	expect(data.saved).toBe(true);
	await expect(processLink).toHaveAttribute('href', '/courses/os/wiki/concepts/process');
	await expect(finish.getByRole('status')).toHaveText('수업 정리가 완료되었습니다.');
	await expect(finish.getByRole('heading', { name: '복습 퀴즈 3문항' })).toBeVisible();
	await expect(finish.getByRole('button', { name: '정답과 근거 보기' })).toHaveCount(3);
	await expect(finish.getByText('정답 · 준비(ready)')).toBeHidden();
	await finish.getByRole('button', { name: '정답과 근거 보기' }).first().click();
	await expect(finish.getByText('정답 · 준비(ready)')).toBeVisible();
	const quizEvidence = finish.getByRole('list', { name: '정답 근거' }).first();
	await expect(quizEvidence.getByRole('link', { name: '슬라이드 3' })).toHaveAttribute('href', '#slide-3');
	await expect(quizEvidence.getByRole('link', { name: '00:25' })).toHaveAttribute('href', '#chunk-0');
	await expect(finish.getByRole('heading', { name: '2주차 미리보기: 1주차와 연결되는 개념' })).toBeVisible();
	expect(errors).toEqual([]);

	const files = await courseWiki(request);
	const concept = files.find(({ path }) => path === 'course/concepts/context-switch.md');
	expect(concept?.content).toMatch(/^---\ntype: "?Concept"?\n/);
	expect(files.some(({ path }) => path === 'course/lectures/week01.md')).toBe(true);
	expect(new Set(files.map(({ path }) => path)).size).toBe(files.length);
	expect(files.every(({ path }) => /^(?:course\/(?:concepts|lectures)\/)?[\w-]+\.md$/.test(path))).toBe(true);
	const preview = finish.locator('[data-preview]');
	await expect(preview.getByRole('link', { name: '프로세스 상태', exact: true })).toHaveAttribute(
		'href', '/courses/os/wiki/concepts/process-state',
	);
	const scheduler = preview.getByRole('link', { name: 'CPU 스케줄러', exact: true });
	if (files.some(({ path }) => path === 'course/concepts/cpu-scheduler.md')) {
		await expect(scheduler.first()).toHaveAttribute('href', '/courses/os/wiki/concepts/cpu-scheduler');
	} else {
		await expect(scheduler).toHaveCount(0);
		await expect(preview.getByText('CPU 스케줄러', { exact: true }).first()).toBeVisible();
	}

	if (process.env.FINISH_SCREENSHOTS === '1') {
		await page.screenshot({ path: 'docs/screenshots/finish.png', fullPage: true, animations: 'disabled' });
	}

	expect(errors).toEqual([]);
});

test('sample finish shows the same wiki changes on every run and leaves the shared wiki alone', async ({
	page, request,
}) => {
	const errors = trackConsoleErrors(page);
	const before = await courseWiki(request);
	let first: FinishResult['changes'] | undefined;
	// The judge bot repeats the sample flow on one shared database.
	for (let run = 0; run < 3; run++) {
		const { finish, data } = await finishLecture(page);
		expect(data.saved).toBe(true);
		expect(data.summary).toMatch(/^위키 문서 .*(새로 추가|보완)/);
		const badges = finish.locator('[data-change-kind]');
		const created = finish.locator('[data-change-kind]', { hasText: /^새로 추가$/ });
		const refined = finish.locator('[data-change-kind]', { hasText: /^보완$/ });
		await expect(badges.first()).toBeVisible();
		expect(await created.count() + await refined.count()).toBeGreaterThanOrEqual(1);
		await expect(finish.locator('[data-questions] > li')).toHaveCount(3);
		first ??= data.changes;
		expect(data.changes).toEqual(first);
	}
	expect(first!.map(({ action }) => action)).not.toContain('unchanged');
	expect(await courseWiki(request)).toEqual(before);
	expect(errors).toEqual([]);

	if (process.env.FINISH_SCREENSHOTS === '1') {
		const wiki = page.locator('[data-component="FinishClass"] section[aria-labelledby="finish-wiki-heading"]');
		await wiki.screenshot({ path: 'docs/screenshots/finish-repeat.png', animations: 'disabled' });
		await page.setViewportSize({ width: 390, height: 844 });
		await wiki.screenshot({ path: 'docs/screenshots/finish-repeat-mobile.png', animations: 'disabled' });
	}
});

test('sample lecture finish fits a 390px screen', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	await page.setViewportSize({ width: 390, height: 844 });
	const { finish } = await finishLecture(page);
	await finish.getByRole('button', { name: '정답과 근거 보기' }).first().click();
	await expect(finish.getByText('정답 · 준비(ready)')).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
	expect(errors).toEqual([]);

	if (process.env.FINISH_SCREENSHOTS === '1') {
		await page.screenshot({ path: 'docs/screenshots/finish-mobile.png', fullPage: true, animations: 'disabled' });
	}
});

test('finish rejects oversized notes and bodies before processing', async ({ request, baseURL }) => {
	const headers = sameOriginHeaders(baseURL);
	const note = await request.post('/api/lectures/1/finish', {
		headers,
		data: { sample: true, note: '필'.repeat(4_001) },
	});
	expect(note.status()).toBe(413);
	expect(await note.json()).toEqual({ error: '필기는 4,000자 이내로 줄여 주세요.' });

	const body = await request.post('/api/lectures/1/finish', {
		headers,
		data: { sample: true, note: '', excess: 'x'.repeat(16 * 1024) },
	});
	expect(body.status()).toBe(413);
	expect(await body.json()).toEqual({ error: '수업 종료 요청은 16KB 이내로 보내 주세요.' });
});

test('finish displays the API size error in Korean', async ({ page }) => {
	await page.route('**/api/lectures/1/finish', async (route) => {
		const response = await route.fetch({ postData: { sample: true, note: '필'.repeat(4_001) } });
		await route.fulfill({ response });
	});
	await page.goto('/lecture/1?sample=1');
	const finish = page.locator('[data-component="FinishClass"]');
	await finish.getByRole('button', { name: '수업 종료 · 위키 업데이트' }).click();
	await expect(finish.getByRole('status')).toHaveText('필기는 4,000자 이내로 줄여 주세요.');
	await expect(finish.getByRole('heading', { name: '복습 퀴즈 3문항' })).toBeHidden();
});

test('finish still shows quizzes and preview when persistence fails', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	await page.route('**/api/lectures/1/finish', async (route) => {
		const response = await route.fetch();
		const data = await response.json() as FinishResult;
		await route.fulfill({
			response,
			json: { ...data, saved: false, summary: '이번에는 위키를 저장하지 못했어요.' },
		});
	});
	const { finish } = await finishLecture(page);
	await expect(finish.getByText('이번에는 위키를 저장하지 못했어요.')).toBeVisible();
	await expect(finish.getByRole('status')).toBeHidden();
	await expect(finish.getByRole('button', { name: '정답과 근거 보기' })).toHaveCount(3);
	await expect(finish.getByRole('heading', { name: '2주차 미리보기: 1주차와 연결되는 개념' })).toBeVisible();
	expect(errors).toEqual([]);
});

test('review quiz choices grade the answer and open its evidence (#59)', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	const { finish } = await finishLecture(page);
	const quizzes = finish.locator('[data-questions] > li');

	await quizzes.nth(0).getByRole('button', { name: '2. 준비(ready)' }).click();
	await expect(quizzes.nth(0).getByRole('status')).toHaveText('정답이에요.');
	await expect(quizzes.nth(0).getByText('정답 · 준비(ready)')).toBeVisible();
	await expect(quizzes.nth(0).getByRole('list', { name: '정답 근거' }).getByRole('link').first()).toBeVisible();
	await expect(quizzes.nth(0).getByRole('button', { name: '1. 실행(running)' })).toBeDisabled();

	await quizzes.nth(2).getByRole('button', { name: '1. 코드 영역' }).click();
	await expect(quizzes.nth(2).getByRole('status')).toHaveText('아쉬워요. 정답은 3번이에요.');
	await expect(quizzes.nth(2).getByRole('button', { name: '정답과 근거 접기' })).toBeVisible();
	expect(errors).toEqual([]);
});

// #77 Ending a recorded lecture with nothing transcribed is refused instead of being written up
// from the sample transcript, and the shared wiki stays as it was.
test('finishing a recorded lecture with no transcript explains why and leaves the wiki alone', async ({ page, request, baseURL }) => {
	const before = await courseWiki(request);
	const response = await request.post('/api/lectures/1/finish', {
		headers: sameOriginHeaders(baseURL),
		data: { note: '', sample: false },
	});
	expect(response.status()).toBe(422);
	expect((await response.json()).error).toContain('녹음된 강의 내용이 없어요');
	expect(await courseWiki(request)).toEqual(before);

	const errors = trackConsoleErrors(page);
	await page.goto('/lecture/1');
	const finish = page.locator('[data-component="FinishClass"]');
	await finish.getByRole('button', { name: '수업 종료 · 위키 업데이트' }).click();
	await expect(finish.getByText('녹음된 강의 내용이 없어요', { exact: false })).toBeVisible();
	expect(errors.filter((message) => !message.includes('422'))).toEqual([]);
});
