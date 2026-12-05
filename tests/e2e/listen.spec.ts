import { expect, test } from '@playwright/test';
import { sameOriginHeaders, trackConsoleErrors } from './helpers';

const lecture = '/lecture/1?sample=1';

test('replays the lecture in order alongside the aligned slides', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	await page.goto(lecture);
	await expect(page.getByRole('heading', { name: '프로세스와 스레드', exact: true })).toBeVisible();
	await expect(page.locator('#chunk-0')).toBeVisible();
	await expect(page.locator('#chunk-1')).toBeHidden();
	await expect(page.locator('#slide-2')).toHaveAttribute('aria-current', 'true');
	await expect(page.locator('#chunk-2')).toBeVisible({ timeout: 5000 });
	await expect(page.locator('#slide-6')).toHaveAttribute('aria-current', 'true');
	await expect(page.getByRole('list', { name: '강의 전사', exact: true }).locator('[data-range]'))
		.toHaveText(['00:00–00:30', '00:28–00:58', '00:56–01:23']);
	await expect(page.locator('#slide-6 img')).toHaveJSProperty('complete', true);
	expect(await page.locator('#slide-6 img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
	await expect.poll(() => page.locator('audio').evaluate((audio: HTMLAudioElement) => audio.duration))
		.toBeGreaterThan(80);
	if (process.env.LISTEN_SCREENSHOTS === '1') {
		await page.screenshot({ path: 'docs/screenshots/listen.png', fullPage: true });
	}
	await page.locator('#chunk-1').getByRole('link', { name: '5번 슬라이드', exact: true }).click();
	await expect(page.locator('#slide-5')).toBeVisible();
	await expect(page).toHaveURL(/#slide-5$/);
	expect(errors).toEqual([]);
});

test('sample audio shows the transcript only through the playback position', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	await page.goto(lecture);
	await expect(page.locator('#chunk-2')).toBeVisible({ timeout: 5000 });
	const audio = page.locator('audio');
	await expect.poll(() => audio.evaluate((player: HTMLAudioElement) =>
		player.seekable.length ? player.seekable.end(0) : 0)).toBeGreaterThan(80);
	await audio.evaluate((player: HTMLAudioElement) => player.play());
	await expect(page.locator('#chunk-0')).toHaveAttribute('aria-current', 'step');
	await expect(page.locator('#chunk-1')).toBeHidden();
	await audio.evaluate((player: HTMLAudioElement) => { player.currentTime = 29; });
	await expect(page.locator('#chunk-1')).toHaveAttribute('aria-current', 'step');
	await expect(page.locator('#slide-5')).toHaveAttribute('aria-current', 'true');
	await expect(page.locator('#chunk-2')).toBeHidden();
	await audio.evaluate((player: HTMLAudioElement) => { player.currentTime = 57; });
	await expect(page.locator('#chunk-2')).toHaveAttribute('aria-current', 'step');
	await expect(page.locator('#slide-6')).toHaveAttribute('aria-current', 'true');
	await audio.evaluate((player: HTMLAudioElement) => { player.currentTime = 10; });
	await expect(page.locator('#chunk-0')).toHaveAttribute('aria-current', 'step');
	await expect(page.locator('#chunk-2')).toBeHidden();
	expect(errors).toEqual([]);
});

test('a chunk anchor selects the cited slide, or the chunk\'s own slide when none is cited', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	await page.goto(`${lecture}#chunk-1/slide-4`);
	await expect(page.locator('#chunk-1')).toBeVisible();
	await expect(page.locator('#slide-4')).toHaveAttribute('aria-current', 'true');
	await page.goto(`${lecture}#chunk-1`);
	await expect(page.locator('#chunk-1')).toBeVisible();
	await expect(page.locator('#slide-5')).toHaveAttribute('aria-current', 'true');
	expect(errors).toEqual([]);
});

test('stacks the same lecture at 390px', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(lecture);
	await expect(page.locator('#chunk-2')).toBeVisible({ timeout: 5000 });
	const slides = await page.getByRole('heading', { name: '강의 슬라이드', exact: true }).boundingBox();
	const transcript = await page.getByRole('heading', { name: '함께 듣기', exact: true }).boundingBox();
	expect(transcript!.y).toBeGreaterThan(slides!.y);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	if (process.env.LISTEN_SCREENSHOTS === '1') {
		await page.screenshot({ path: 'docs/screenshots/listen-mobile.png', fullPage: true });
	}
	expect(errors).toEqual([]);
});

test('explains microphone permission denial and keeps the sample link available', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	await page.addInitScript(() => {
		navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('', 'NotAllowedError'));
	});
	await page.goto('/lecture/1');
	await page.getByRole('button', { name: '수업 듣기 시작', exact: true }).click();
	await expect(page.locator('[data-listen-status]')).toContainText('마이크 권한이 거부되었어요.');
	await page.getByRole('link', { name: '예시 데이터로 체험하기', exact: true }).click();
	await expect(page).toHaveURL(lecture);
	await expect(page.locator('#chunk-2')).toBeVisible();
	expect(errors).toEqual([]);
});

test('serves the precomputed fallback to sample API requests', async ({ request, baseURL }) => {
	const response = await request.post('/api/lectures/1/chunks?sample=1', {
		headers: sameOriginHeaders(baseURL),
		multipart: { chunk_index: '1' },
	});
	await expect(response).toBeOK();
	expect(await response.json()).toMatchObject({
		data: { index: 1, start: 28, end: 58, slide: 5 },
		source: 'fallback',
		saved: false,
	});
});

// The streamed size cap (413) is covered in tests/unit/listen-upload.test.ts: `astro preview`
// proxies requests to workerd and turns an early 413 on an unread body into a 500.
test('rejects files that only claim to be WAV', async ({ request, baseURL }) => {
	const headers = sameOriginHeaders(baseURL);
	async function upload(size: number) {
		return request.post('/api/lectures/1/chunks', {
			headers,
			multipart: {
				chunk_index: '0',
				end: '30',
				audio: { name: 'lecture.wav', mimeType: 'audio/wav', buffer: Buffer.alloc(size) },
			},
		});
	}
	expect((await upload(120)).status()).toBe(400);
});

test('keeps slide text readable on desktop and shows the key line as text at 390px', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto(lecture);
	const width = await page.locator('#slide-2 img').evaluate((img: HTMLImageElement) => img.getBoundingClientRect().width);
	// Slide SVG body text is 30px on a 1280px-wide canvas.
	expect(width * 30 / 1280).toBeGreaterThanOrEqual(14);
	if (process.env.LISTEN_SCREENSHOTS === '1') {
		console.log(`slide body text: ${(width * 30 / 1280).toFixed(1)}px`);
		await page.screenshot({ path: 'docs/screenshots/listen-slide-desktop.png' });
	}
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(page.locator('#slide-2 [data-slide-key]')).toBeVisible();
	await expect(page.locator('#slide-2 [data-slide-key]')).toContainText('코드 · 데이터 · 힙 · 스택');
	if (process.env.LISTEN_SCREENSHOTS === '1') {
		await page.screenshot({ path: 'docs/screenshots/listen-slide-mobile.png' });
	}
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	expect(errors).toEqual([]);
});
