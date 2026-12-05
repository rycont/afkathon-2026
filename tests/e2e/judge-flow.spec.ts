import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { trackConsoleErrors } from './helpers';
import { expectNoHorizontalOverflow, openWeek2Evidence, runJudgeFlow } from '../judge-flow';

// Judge-bot core flow on the built Worker (#20). The same flow runs against the
// deployed URL after every deploy (#32); the steps live in tests/judge-flow.ts.
const SCREENSHOT_DIR = path.resolve('docs', 'screenshots');

test.describe('심사 봇 핵심 흐름', () => {
	test.beforeAll(() => mkdirSync(SCREENSHOT_DIR, { recursive: true }));

	test('1→2→3단계 전체 흐름: 클릭과 입력만으로 3분 이내, 콘솔 오류 0건', async ({ page }) => {
		test.setTimeout(3 * 60 * 1000);
		const errors = trackConsoleErrors(page);

		const { quiz, week2Evidence } = await runJudgeFlow(page);

		await quiz.scrollIntoViewIfNeeded();
		await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'judge-flow-step3.png'), animations: 'disabled' });
		await openWeek2Evidence(page, week2Evidence);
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
				await expectNoHorizontalOverflow(page, url);
				await page.screenshot({ path: path.join(SCREENSHOT_DIR, file), fullPage: url === '/', animations: 'disabled' });
			}
			expect(errors, 'browser console errors').toEqual([]);
		} finally {
			await context.close();
		}
	});
});
