import { expect, test, type Page } from '@playwright/test';
import sample from '../../src/data/sample/week01.feedback.json' with { type: 'json' };
import { trackConsoleErrors } from './helpers';

const path = '/api/lectures/1/feedback';
const placeholder = '수업을 들으며 필기를 적어 보세요';

async function openSample(page: Page) {
	await page.goto('/lecture/1?sample=1');
	return page.locator('[data-component="NoteFeedback"]');
}

test('a custom note can open the fallback example without changing the typed note', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	const section = await openSample(page);
	const note = '스레드는 코드와 힙을 공유한다.';
	await page.getByPlaceholder(placeholder).fill(note);
	const feedbackResponse = page.waitForResponse((response) => new URL(response.url()).pathname === path);
	await page.getByRole('button', { name: '피드백 받기' }).click();
	const response = await feedbackResponse;
	expect(response.ok()).toBe(true);
	expect((await response.json()).source).toBe('fallback');

	await expect(section.getByRole('status')).toContainText('내 필기 분석을 완료하지 못했어요.');
	await expect(section.getByText('오개념', { exact: true })).toBeHidden();
	await section.getByRole('button', { name: '예시 피드백 보기' }).click();
	await expect(page.getByPlaceholder(placeholder)).toHaveValue(note);
	await expect(section.getByRole('heading', { name: '예시 필기 기준 피드백' })).toBeVisible();
	await expect(section.locator('[data-feedback-example] blockquote')).toHaveText(sample.note);
	await expect(section.getByText('놓친 핵심', { exact: true })).toHaveCount(2);
	await expect(section.getByText('오개념', { exact: true })).toBeVisible();
	await expect(section.getByText('연결', { exact: true })).toBeVisible();
	const misconception = section.getByRole('article').filter({ hasText: '스레드는 코드와 힙을 공유한다' });
	await expect(misconception.getByRole('link', { name: '슬라이드 6' }).first()).toHaveAttribute('href', '#slide-6');
	await expect(misconception.getByRole('link', { name: '전사 01:03' }).first()).toHaveAttribute('href', '#chunk-2/slide-6');
	await expect(misconception.locator('blockquote').last()).toContainText('코드, 데이터, 힙은 같은 프로세스의 스레드끼리 공유합니다');

	if (process.env.FEEDBACK_SCREENSHOTS === '1') {
		await section.screenshot({ path: 'docs/screenshots/feedback.png' });
	}

	await page.setViewportSize({ width: 390, height: 844 });
	await expect(section.getByRole('button', { name: '피드백 받기' })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	if (process.env.FEEDBACK_SCREENSHOTS === '1') {
		const clip = await section.evaluate((element) => {
			const bounds = element.getBoundingClientRect();
			return { x: 0, y: Math.floor(bounds.top + window.scrollY), width: 390, height: Math.ceil(bounds.height) };
		});
		await page.screenshot({ path: 'docs/screenshots/feedback-mobile.png', fullPage: true, clip });
	}

	await misconception.getByRole('button', { name: '숨기기' }).click();
	await expect(misconception).toHaveCount(0);
	await expect(section.getByText('연결', { exact: true })).toBeVisible();
	expect(errors).toEqual([]);
});

test('the loaded example note gets its own feedback, and transcript evidence selects the cited slide', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	const section = await openSample(page);
	await section.getByRole('button', { name: '예시 필기 불러오기' }).click();
	await expect(page.getByPlaceholder(placeholder)).toHaveValue(sample.note);
	await section.getByRole('button', { name: '피드백 받기' }).click();

	const pcb = section.getByRole('article').filter({ hasText: 'PCB에는 레지스터 값도 저장된다' });
	await expect(pcb).toBeVisible();
	await expect(section.getByText('오개념', { exact: true })).toBeVisible();
	await expect(section.getByRole('heading', { name: '예시 필기 기준 피드백' })).toBeHidden();

	// Chunk 1 is aligned to slide 5, but this evidence quotes the part of it about slide 4.
	const evidence = pcb.getByRole('link', { name: '전사 00:37' });
	await expect(evidence).toHaveAttribute('href', '#chunk-1/slide-4');
	await evidence.click();
	await expect(page.locator('#chunk-1')).toBeVisible();
	await expect(page.locator('#slide-4')).toHaveAttribute('aria-current', 'true');
	await expect(page.locator('#slide-5')).toBeHidden();
	await page.waitForTimeout(3000);
	await expect(page.locator('#slide-4'), 'the sample replay keeps the cited slide').toHaveAttribute('aria-current', 'true');

	if (process.env.FEEDBACK_SCREENSHOTS === '1') {
		await section.screenshot({ path: 'docs/screenshots/feedback-example.png' });
		await page.setViewportSize({ width: 390, height: 844 });
		const clip = await section.evaluate((element) => {
			const bounds = element.getBoundingClientRect();
			return { x: 0, y: Math.floor(bounds.top + window.scrollY), width: 390, height: Math.ceil(bounds.height) };
		});
		await page.screenshot({ path: 'docs/screenshots/feedback-example-mobile.png', fullPage: true, clip });
	}
	expect(errors).toEqual([]);
});

test('clicking a button below the note does not request feedback on blur', async ({ page }) => {
	await page.clock.install();
	const section = await openSample(page);
	await section.evaluate((element) => {
		const button = document.createElement('button');
		button.type = 'button';
		button.textContent = '아래 버튼';
		button.addEventListener('click', () => { button.textContent = '아래 버튼을 눌렀어요'; });
		element.insertAdjacentElement('afterend', button);
	});

	const calls: string[] = [];
	page.on('request', (request) => {
		if (new URL(request.url()).pathname === path) calls.push(request.method());
	});
	await page.getByPlaceholder(placeholder).fill(sample.note);
	await page.getByRole('button', { name: '아래 버튼', exact: true }).click();
	await expect(page.getByRole('button', { name: '아래 버튼을 눌렀어요' })).toBeVisible();
	await page.clock.runFor(1000);
	expect(calls).toEqual([]);
});

test('live notes send the rendered transcript and link fallback evidence to the sample lecture', async ({ page }) => {
	await page.goto('/lecture/1');
	const section = page.locator('[data-component="NoteFeedback"]');
	await section.evaluate((element) => {
		element.insertAdjacentHTML('beforebegin', `
			<ol>
				<li id="chunk-7" data-chunk-slide="5">
					<span data-range>03:16–03:46</span>
					<p data-chunk-text>문맥 교환에 비용이 들어요.</p>
				</li>
			</ol>
		`);
	});
	const note = '문맥 교환이 성능에 영향을 준다.';
	await page.getByPlaceholder(placeholder).fill(note);
	const request = page.waitForRequest((request) => new URL(request.url()).pathname === path);
	await section.getByRole('button', { name: '피드백 받기' }).click();
	expect((await request).postDataJSON()).toEqual({
		note,
		sample: false,
		transcript: [{ index: 7, slide: 5, range: '03:16–03:46', text: '문맥 교환에 비용이 들어요.' }],
	});
	await section.getByRole('button', { name: '예시 피드백 보기' }).click();
	await expect(section.getByRole('link', { name: '전사 00:44' })).toHaveAttribute('href', '/lecture/1?sample=1#chunk-1/slide-5');
});

test('oversized live notes and transcript show the Korean 413 message', async ({ page }) => {
	await page.goto('/lecture/1');
	const section = page.locator('[data-component="NoteFeedback"]');
	await section.evaluate((element) => {
		element.insertAdjacentHTML('beforebegin', `
			<li id="chunk-7" data-chunk-slide="5">
				<span data-range>03:16–03:46</span>
				<p data-chunk-text>${'전사 내용 '.repeat(1300)}</p>
			</li>
		`);
	});
	await page.getByPlaceholder(placeholder).fill('문맥 교환이 성능에 영향을 준다.');
	const response = page.waitForResponse((response) => new URL(response.url()).pathname === path);
	await section.getByRole('button', { name: '피드백 받기' }).click();
	expect((await response).status()).toBe(413);
	await expect(section.getByRole('alert')).toHaveText('필기와 강의 전사를 합친 길이가 너무 길어요. 한 번에 최대 16KB까지 보낼 수 있어요.');
});

test('automatic feedback waits 90 seconds and only requests changed notes', async ({ page }) => {
	await page.clock.install();
	const section = await openSample(page);
	const input = page.getByPlaceholder(placeholder);
	const calls: string[] = [];
	page.on('request', (request) => {
		if (new URL(request.url()).pathname === path) calls.push(request.postDataJSON().note);
	});

	await input.fill(sample.note);
	await page.clock.runFor(89_000);
	expect(calls).toEqual([]);

	await page.clock.runFor(1000);
	await expect(section.getByText('오개념', { exact: true })).toBeVisible();
	expect(calls).toEqual([sample.note]);

	await page.clock.runFor(120_000);
	expect(calls).toEqual([sample.note]);

	const updated = `${sample.note}\n스레드의 스택은 독립적이다.`;
	await input.fill(updated);
	await page.clock.runFor(89_000);
	expect(calls).toEqual([sample.note]);

	await page.clock.runFor(1000);
	await expect.poll(() => calls).toEqual([sample.note, updated]);
	await page.clock.runFor(90_000);
	expect(calls).toHaveLength(2);
});

test('feedback results open with a type summary and the misconception card first', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	const section = await openSample(page);
	await section.getByRole('button', { name: '예시 필기 불러오기' }).click();
	await section.getByRole('button', { name: '피드백 받기' }).click();
	await expect(section.getByRole('status')).toHaveText('오개념 1 · 놓친 핵심 2 · 연결 1');
	const cards = section.getByRole('article');
	await expect(cards.first().getByText('오개념', { exact: true })).toBeVisible();
	await expect(cards.last().getByText('연결', { exact: true })).toBeVisible();
	if (process.env.FEEDBACK_SCREENSHOTS === '1') {
		await section.screenshot({ path: 'docs/screenshots/feedback-kinds.png' });
		await page.setViewportSize({ width: 390, height: 844 });
		await section.screenshot({ path: 'docs/screenshots/feedback-kinds-mobile.png' });
	}
	expect(errors).toEqual([]);
});
