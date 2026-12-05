import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { trackConsoleErrors } from './helpers';

// Judge-bot core flow (AGENTS.md > Product > "Core flow for the judge bot", #20).
// Only what the bot can do: click links/buttons, type into inputs found by placeholder.
// Runs without GEMINI_API_KEY, so every AI step must come from the cached fallback.
const SCREENSHOT_DIR = path.resolve('docs', 'screenshots');
const INTERACTIVE = 'a[href], button, input, textarea, select, [tabindex], [role=button]';

/** The bot only sees the first 60 interactive elements (hidden ones included). */
async function expectWithinFirst60(target: Locator) {
	await expect(target).toBeVisible();
	const index = await target.evaluate(
		(element, selector) => [...document.querySelectorAll(selector)].indexOf(element),
		INTERACTIVE,
	);
	expect(index, `${target} position among interactive elements`).toBeGreaterThanOrEqual(0);
	expect(index, `${target} position among interactive elements`).toBeLessThan(60);
}

async function startSample(page: Page) {
	await page.goto('/');
	const start = page.getByRole('link', { name: '예시 데이터로 체험하기' });
	await expectWithinFirst60(start);
	await start.click();
	await page.waitForURL(/\/lecture\/1/);
}

test.describe('심사 봇 핵심 흐름', () => {
	test.beforeAll(() => mkdirSync(SCREENSHOT_DIR, { recursive: true }));

	test('1→2→3단계 전체 흐름: 클릭과 입력만으로 3분 이내, 콘솔 오류 0건', async ({ page }) => {
		test.setTimeout(3 * 60 * 1000);
		const errors = trackConsoleErrors(page);

		// 1단계: 예시 데이터로 체험하기 → 1주차 강의, 슬라이드 옆에 전사 청크
		await startSample(page);
		await expect(page.getByRole('heading', { name: '3단계로 체험하기' })).toBeVisible();
		await expect(page.getByRole('img', { name: /./ }).first()).toBeVisible();
		const transcript = page.getByRole('list', { name: '강의 전사' });
		await expect(transcript.getByRole('listitem').first()).toBeVisible();
		await expect(transcript.getByRole('link', { name: /번 슬라이드/ }).first()).toBeVisible();

		// 2단계 (README): 예시 필기 불러오기 → 피드백 받기 → 오개념 카드 + 슬라이드 6 / 전사 01:03 근거
		const example = page.getByRole('button', { name: '예시 필기 불러오기' });
		await expectWithinFirst60(example);
		await example.click();
		await expect(page.getByPlaceholder('수업을 들으며 필기를 적어 보세요', { exact: true })).not.toHaveValue('');
		const requestFeedback = page.getByRole('button', { name: '피드백 받기' });
		await expectWithinFirst60(requestFeedback);
		await requestFeedback.click();
		const feedback = page.getByLabel('필기 피드백 결과');
		await expect(feedback).toBeVisible({ timeout: 30_000 });
		const misconception = feedback.getByRole('article').filter({ hasText: '오개념' })
			.filter({ has: page.getByRole('heading', { name: '스레드는 코드와 힙을 공유한다' }) }).first();
		await expect(misconception).toBeVisible();
		await expect(misconception.getByRole('link', { name: /슬라이드 6/ }).first()).toBeVisible();
		await expect(misconception.getByRole('link', { name: /01:03/ }).first()).toBeVisible();

		// 3단계 (README): 수업 종료 · 위키 업데이트 → 완료 메시지, 위키 항목, 퀴즈 3문항, 2주차 미리보기
		const finish = page.getByRole('button', { name: '수업 종료 · 위키 업데이트' });
		await expectWithinFirst60(finish);
		const [finishResponse] = await Promise.all([
			page.waitForResponse((response) =>
				response.request().method() === 'POST' &&
				new URL(response.url()).pathname === '/api/lectures/1/finish'),
			finish.click(),
		]);
		expect(finishResponse.ok()).toBe(true);
		const result = await finishResponse.json();
		expect(result.saved).toBe(true);
		expect(result.changes).not.toHaveLength(0);
		await expect(page.getByText('수업 정리가 완료되었습니다.')).toBeVisible({ timeout: 30_000 });
		const wiki = page.getByRole('region', { name: '과목 위키', exact: true });
		await expect(wiki.getByRole('listitem').first()).toBeVisible();
		const quiz = page.getByRole('region', { name: '복습 퀴즈 3문항' });
		await expect(quiz).toBeVisible();
		await expect(quiz.locator('[data-questions] > li')).toHaveCount(3);
		await expect(page.getByRole('heading', { name: '2주차 미리보기: 1주차와 연결되는 개념' })).toBeVisible();
		const firstConnection = page.locator('[data-connections] > li').first();
		await expectWithinFirst60(firstConnection.getByRole('link', { name: '프로세스 상태' }));
		const week2Slide = firstConnection.getByRole('link', { name: '2주차 슬라이드 2' });
		await expectWithinFirst60(week2Slide);

		await page.waitForLoadState('networkidle');
		await quiz.scrollIntoViewIfNeeded();
		await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'judge-flow-step3.png'), animations: 'disabled' });
		await week2Slide.click();
		await expect(page).toHaveURL(/\/lecture\/2\?sample=1#slide-2$/);
		await expect(page.locator('#slide-2')).toHaveAttribute('aria-current', 'true');
		expect(errors, 'browser console errors').toEqual([]);
	});

	test('390px 모바일 스크린샷: 첫 화면과 강의 화면이 가로로 넘치지 않는다', async ({ browser }) => {
		const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
		try {
			const page = await context.newPage();
			const errors = trackConsoleErrors(page);
			for (const [url, file] of [
				['/', 'home-mobile.png'],
				['/lecture/1?sample=1', 'judge-flow-mobile.png'],
			] as const) {
				await page.goto(url);
				await page.waitForLoadState('networkidle');
				const overflow = await page.evaluate(
					() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
				);
				expect(overflow, `horizontal overflow at 390px on ${url}`).toBeLessThanOrEqual(0);
				await page.screenshot({ path: path.join(SCREENSHOT_DIR, file), fullPage: url === '/', animations: 'disabled' });
			}
			expect(errors, 'browser console errors').toEqual([]);
		} finally {
			await context.close();
		}
	});
});
