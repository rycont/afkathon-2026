import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { trackConsoleErrors } from './helpers';

// Judge-bot core flow (AGENTS.md > Product > "Core flow for the judge bot", #20).
// Only what the bot can do: click links/buttons, type into inputs found by placeholder.
// Runs without GEMINI_API_KEY, so every AI step must come from the cached fallback.
const SCREENSHOT_DIR = path.resolve('docs', 'screenshots');
const INTERACTIVE = 'a[href], button, input, textarea, select, [tabindex]';

/** The bot only sees the first 60 interactive elements (hidden ones included). */
async function expectWithinFirst60(page: Page, name: string | RegExp) {
	const target = page.getByRole('button', { name }).or(page.getByRole('link', { name })).first();
	await expect(target).toBeVisible();
	const handle = await target.elementHandle();
	const index = await page.evaluate(
		([selector, element]) => [...document.querySelectorAll(selector as string)].indexOf(element as Element),
		[INTERACTIVE, handle] as const,
	);
	expect(index, `"${name}" position among interactive elements`).toBeGreaterThanOrEqual(0);
	expect(index, `"${name}" position among interactive elements`).toBeLessThan(60);
}

async function startSample(page: Page) {
	await page.goto('/');
	await expectWithinFirst60(page, '예시 데이터로 체험하기');
	await page.getByRole('link', { name: '예시 데이터로 체험하기' }).click();
	await page.waitForURL(/\/lecture\/1/);
}

test.describe('심사 봇 핵심 흐름', () => {
	test.beforeAll(() => mkdirSync(SCREENSHOT_DIR, { recursive: true }));

	test('1단계: 첫 화면 → 예시 1주차 강의가 열리고 슬라이드가 보인다', async ({ page }) => {
		const errors = trackConsoleErrors(page);
		await startSample(page);
		await expect(page.getByRole('heading', { name: '슬라이드 예습' })).toBeVisible();
		await page.waitForLoadState('networkidle');
		expect(errors, 'browser console errors').toEqual([]);
	});

	// Steps 2-3 need #15/#16/#17 on main; enabled as each lands.
	test.fixme('1→2→3단계 전체 흐름 (3분 이내)', async ({ page }) => {
		test.setTimeout(3 * 60 * 1000);
		const errors = trackConsoleErrors(page);
		await startSample(page);

		await page.getByPlaceholder(/필기/).first().fill('PCB에는 프로세스 상태와 레지스터 값이 저장된다. 문맥 교환 때 PCB를 저장하고 복원한다.');
		await expectWithinFirst60(page, '피드백 받기');
		await page.getByRole('button', { name: '피드백 받기' }).click();
		await expect(page.getByText(/슬라이드\s*\d+/).first()).toBeVisible({ timeout: 30_000 });

		await expectWithinFirst60(page, '수업 종료 · 위키 업데이트');
		await page.getByRole('button', { name: '수업 종료 · 위키 업데이트' }).click();
		await expect(page.getByText(/퀴즈/).first()).toBeVisible({ timeout: 30_000 });

		await page.waitForLoadState('networkidle');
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
