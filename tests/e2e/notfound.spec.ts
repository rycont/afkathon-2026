import { expect, test } from '@playwright/test';
import { trackConsoleErrors } from './helpers';

// #27 없는 주소: HTTP 404를 유지하면서 한국어 안내와 복귀 링크를 보여 준다.
const MISSING_PATH = '/lecture/week-99/없는-페이지';

for (const viewport of [
	{ name: 'desktop', width: 1280, height: 800, file: 'notfound.png' },
	{ name: 'mobile', width: 390, height: 844, file: 'notfound-mobile.png' },
]) {
	test(`not found page (${viewport.name}): 404 status, Korean copy, links back`, async ({ page }) => {
		await page.setViewportSize({ width: viewport.width, height: viewport.height });
		const errors = trackConsoleErrors(page);

		const response = await page.goto(MISSING_PATH);
		expect(response?.status()).toBe(404);
		await expect(page).toHaveTitle(/페이지를 찾을 수 없습니다/);
		await expect(page.getByRole('heading', { name: '페이지를 찾을 수 없습니다', level: 1 })).toBeVisible();
		await expect(page.getByRole('link', { name: '첫 화면으로' })).toHaveAttribute('href', '/');
		const sample = page.getByRole('link', { name: '예시 데이터로 체험하기' });
		await expect(sample).toHaveAttribute('href', '/lecture/1?sample=1');

		// 390px에서 가로로 넘치지 않는다.
		const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
		expect(overflow).toBeLessThanOrEqual(0);

		await page.screenshot({ path: `docs/screenshots/${viewport.file}`, animations: 'disabled' });

		await sample.click();
		await expect(page).toHaveURL(/\/lecture\/1\?sample=1$/);

		// Chrome logs the 404 document response itself as a console error; anything else is a real error.
		const status404 = 'Failed to load resource: the server responded with a status of 404 (Not Found)';
		expect(errors.filter((e) => e !== status404)).toEqual([]);
	});
}
