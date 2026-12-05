import { expect, test, type Page } from '@playwright/test';
import { trackConsoleErrors } from './helpers';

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
	const [request] = await Promise.all([
		page.waitForRequest((request) =>
			request.method() === 'POST' && new URL(request.url()).pathname === '/api/lectures/1/finish'),
		button.click(),
	]);
	expect(request.postDataJSON()).toEqual({ note, sample: true });
	await expect(finish.getByRole('heading', { name: '갱신된 코스 위키' })).toBeVisible();
	return finish;
}

test('sample lecture finish shows wiki changes, three quizzes, and week 2 connections', async ({ page, request }) => {
	const errors = trackConsoleErrors(page);
	const finish = await finishLecture(page);
	await expect(finish.getByRole('link', { name: '코스 위키 열기' })).toHaveAttribute('href', '/courses/os/wiki');
	await expect(finish.getByRole('link', { name: '프로세스', exact: true })).toHaveAttribute(
		'href',
		'/courses/os/wiki/concepts/process',
	);
	await expect(finish.getByRole('link', { name: '프로세스', exact: true })).toBeVisible();
	await expect(finish.getByText('새로 추가').first()).toBeVisible();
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

	const response = await request.get('/api/courses/os/okf');
	expect(response.ok()).toBeTruthy();
	const { files } = await response.json() as { files: { path: string; content: string }[] };
	const concept = files.find(({ path }) => path === 'course/concepts/context-switch.md');
	expect(concept?.content).toMatch(/^---\ntype: "?Concept"?\n/);
	expect(files.some(({ path }) => path === 'course/lectures/week01.md')).toBe(true);
	expect(new Set(files.map(({ path }) => path)).size).toBe(files.length);
	expect(files.every(({ path }) => /^(?:course\/(?:concepts|lectures)\/)?[\w-]+\.md$/.test(path))).toBe(true);

	if (process.env.FINISH_SCREENSHOTS === '1') {
		await page.screenshot({ path: 'docs/screenshots/finish.png', fullPage: true, animations: 'disabled' });
	}
});

test('sample lecture finish fits a 390px screen', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	await page.setViewportSize({ width: 390, height: 844 });
	const finish = await finishLecture(page);
	await finish.getByRole('button', { name: '정답과 근거 보기' }).first().click();
	await expect(finish.getByText('정답 · 준비(ready)')).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
	expect(errors).toEqual([]);

	if (process.env.FINISH_SCREENSHOTS === '1') {
		await page.screenshot({ path: 'docs/screenshots/finish-mobile.png', fullPage: true, animations: 'disabled' });
	}
});
