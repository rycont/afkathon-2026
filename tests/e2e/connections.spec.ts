import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

// #18 누적: 2주차를 열면 1주차 위키 개념과의 연결이 근거와 함께 보이고,
// 연결된 개념을 누르면 그 위키 항목이 열린다. 예시 데이터 경로는 캐시만 쓴다.
const SCREENSHOT_DIR = path.resolve('docs', 'screenshots');

test('week 2 lists connections to week 1 concepts with evidence and opens the wiki item', async ({ page }) => {
	const errors: string[] = [];
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));

	// 누적 화면은 1주차 수업이 끝난 뒤 이어지는 장면이므로, 주차 이동 링크로 들어간다.
	await page.goto('/lecture/1?sample=1');
	await page.getByTestId('week-nav-2').click();
	await expect(page).toHaveURL(/\/lecture\/2/);
	const section = page.getByTestId('week-connections');
	await expect(section).toBeVisible();
	await expect(section).toContainText('2주차 미리보기: 1주차와 연결되는 개념');
	await expect(section).toContainText('2주차 CPU 스케줄링은 1주차의 프로세스 상태');

	const connections = page.getByTestId('week-connection');
	await expect(connections).toHaveCount(4);

	const pcb = connections.filter({ hasText: '프로세스 제어 블록(PCB)' });
	await expect(pcb).toContainText('준비 큐의 각 항목은 1주차의 PCB를 가리킵니다');
	await expect(pcb.getByTestId('connection-evidence').first()).toContainText('2주차 슬라이드 2');
	await expect(pcb).toContainText('1주차 슬라이드 4');

	await pcb.getByTestId('connection-link').click();
	await expect(page.getByRole('heading', { name: '프로세스 제어 블록(PCB)', level: 1 })).toBeVisible();
	await expect(page.getByTestId('wiki-evidence')).toContainText('1주차 강의 00:32');
	expect(errors).toEqual([]);
});

test('week 2 points at the connections from a banner in the first view (#46)', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto('/lecture/2?sample=1');
	const banner = page.getByTestId('connections-banner');
	await expect(banner).toContainText('지난주 개념 3개가 오늘 강의에 다시 나와요.');
	await expect(banner).toBeInViewport();
	await banner.click();
	await expect(page).toHaveURL(/#week-connections$/);
	await expect(page.getByTestId('week-connections')).toBeInViewport();
});

test('a lecture without earlier material shows no accumulation section', async ({ page }) => {
	await page.goto('/lecture/1?sample=1');
	await expect(page.getByTestId('week-connections')).toHaveCount(0);
	await expect(page.getByTestId('connections-banner')).toHaveCount(0);
});

test('week2-connections.png: 390px 폭에서도 연결 목록 레이아웃이 넘치지 않는다', async ({ browser }) => {
	mkdirSync(SCREENSHOT_DIR, { recursive: true });
	const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
	try {
		const page = await context.newPage();
		await page.goto('/lecture/2?sample=1');
		await expect(page.getByTestId('week-connections')).toBeVisible();
		await page.waitForLoadState('networkidle');

		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
		);
		expect(overflow, 'horizontal overflow in px at 390px width').toBeLessThanOrEqual(0);

		await page.getByTestId('week-connections').scrollIntoViewIfNeeded();
		await page.screenshot({
			path: path.join(SCREENSHOT_DIR, 'week2-connections.png'),
			fullPage: true,
			animations: 'disabled',
		});
	} finally {
		await context.close();
	}
});
