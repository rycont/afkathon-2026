import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { trackConsoleErrors } from '../e2e/helpers';
import { expectNoHorizontalOverflow, openWeek2Evidence, runJudgeFlow } from '../judge-flow';

// #32: the same judge flow runs against the URL that CI just deployed.
// Only public sample data is used, so the shared D1 state must survive the run (#25, #31, #33).
const SCREENSHOT_DIR = path.resolve('public-smoke', 'screenshots');

async function sharedOkf(request: APIRequestContext) {
	const response = await request.get('/api/courses/os/okf');
	expect(response.ok(), 'shared wiki export').toBeTruthy();
	return response.json() as Promise<{ files: { path: string; content: string }[] }>;
}

test.beforeAll(() => mkdirSync(SCREENSHOT_DIR, { recursive: true }));

test('공개 URL에서 세 단계와 근거 링크가 동작하고 공유 데이터는 그대로다', async ({ page, request }) => {
	test.setTimeout(3 * 60 * 1000);
	const errors = trackConsoleErrors(page);
	const before = await sharedOkf(request);

	const { quiz, week2Evidence } = await runJudgeFlow(page);

	await quiz.scrollIntoViewIfNeeded();
	await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'public-step3.png'), animations: 'disabled' });
	await openWeek2Evidence(page, week2Evidence);
	expect(errors, 'browser console errors').toEqual([]);

	expect(await sharedOkf(request), 'shared wiki after the smoke run').toEqual(before);
});

test('공개 URL의 390px 화면이 가로로 넘치지 않는다', async ({ browser }) => {
	const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
	try {
		const page = await context.newPage();
		const errors = trackConsoleErrors(page);
		for (const [url, file] of [
			['/', 'public-home-mobile.png'],
			['/lecture/1?sample=1', 'public-lecture-mobile.png'],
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
