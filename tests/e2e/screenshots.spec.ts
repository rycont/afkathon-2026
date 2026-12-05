import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { submitIdeaForm, uniqueSuffix } from './helpers';

// Evidence screenshots for #6/#7. Written to docs/screenshots/, which CI
// uploads as the `screenshots` artifact. Paths resolve from the repo root,
// which is where `npm run test:e2e` runs.
const SCREENSHOT_DIR = path.resolve('docs', 'screenshots');

test.describe('스크린샷 증빙', () => {
	test.beforeAll(() => {
		mkdirSync(SCREENSHOT_DIR, { recursive: true });
	});

	test('board.png: 아이디어 보드 첫 화면', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByTestId('idea-form')).toBeVisible();
		await page.waitForLoadState('networkidle');

		await page.screenshot({
			path: path.join(SCREENSHOT_DIR, 'board.png'),
			fullPage: true,
			animations: 'disabled',
		});
	});

	test('board-with-idea.png: 아이디어를 저장한 뒤의 보드', async ({ page }) => {
		const title = `발표 자료 초안 정리 ${uniqueSuffix()}`;
		const notes = '슬라이드마다 핵심 문장을 한 줄씩 먼저 적는다';

		await page.goto('/');
		await submitIdeaForm(page, title, notes);

		const item = page.getByTestId('idea-item').filter({ hasText: title });
		await expect(item).toBeVisible();
		await page.waitForLoadState('networkidle');
		await item.scrollIntoViewIfNeeded();

		await page.screenshot({
			path: path.join(SCREENSHOT_DIR, 'board-with-idea.png'),
			fullPage: true,
			animations: 'disabled',
		});
	});

	test('board-mobile.png: 390px 폭에서도 레이아웃이 넘치지 않는다', async ({ browser }) => {
		const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
		try {
			const page = await context.newPage();
			await page.goto('/');
			await expect(page.getByTestId('idea-form')).toBeVisible();
			await page.waitForLoadState('networkidle');

			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
			);
			expect(overflow, 'horizontal overflow in px at 390px width').toBeLessThanOrEqual(0);

			await page.screenshot({
				path: path.join(SCREENSHOT_DIR, 'board-mobile.png'),
				fullPage: true,
				animations: 'disabled',
			});
		} finally {
			await context.close();
		}
	});
});
