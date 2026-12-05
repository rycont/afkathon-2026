import { expect, test, type Page } from '@playwright/test';
import sample from '../../src/data/sample/week01.feedback.json' with { type: 'json' };
import { trackConsoleErrors } from './helpers';

const path = '/api/lectures/1/feedback';
const placeholder = '수업을 들으며 필기를 적어 보세요';

async function openSample(page: Page) {
	await page.goto('/lecture/1?sample=1');
	return page.locator('[data-component="NoteFeedback"]');
}

test('on the sample lecture a custom note gets labelled example feedback right away (#83)', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	const section = await openSample(page);
	const note = '스레드는 코드와 힙을 공유한다.';
	await page.getByPlaceholder(placeholder).fill(note);
	const feedbackResponse = page.waitForResponse((response) => new URL(response.url()).pathname === path);
	await page.getByRole('button', { name: '피드백 받기' }).click();
	const response = await feedbackResponse;
	expect(response.ok()).toBe(true);
	expect((await response.json()).source).toBe('fallback');

	await expect(section.getByRole('status')).toContainText('예시 필기 기준 피드백을 보여 드려요');
	await expect(section.getByText('피드백을 받지 못했어요')).toHaveCount(0);
	await expect(section.getByRole('button', { name: '다시 분석하기' })).toBeVisible();
	// Example feedback is about another note, so it offers nothing to apply to this one.
	await expect(section.getByRole('button', { name: '필기에 반영' })).toHaveCount(0);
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
	await expect(section.getByRole('alert')).toHaveText('필기와 전사가 너무 길어요. 16KB 이하로 줄여 주세요.');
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

// #40 The button always answers: an empty note or an already-reviewed note gets a status line.
test('clicking 피드백 받기 on a blank or already-reviewed note explains why nothing was sent', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	const section = await openSample(page);
	const calls: string[] = [];
	page.on('request', (request) => {
		if (new URL(request.url()).pathname === path) calls.push(request.postDataJSON().note);
	});
	const button = section.getByRole('button', { name: '피드백 받기' });
	const status = section.locator('[data-feedback-status]');

	// #78 A completely empty note reaches the same message (no native required tooltip).
	await button.click();
	await expect(status).toHaveText('필기를 먼저 적어 주세요.');
	await page.getByPlaceholder(placeholder).fill('   ');
	await button.click();
	await expect(status).toHaveText('필기를 먼저 적어 주세요.');

	await page.getByPlaceholder(placeholder).fill(sample.note);
	await button.click();
	await expect(section.getByText('오개념', { exact: true })).toBeVisible();
	await button.click();
	await expect(status).toContainText('이미 확인한 필기예요.');
	expect(calls).toEqual([sample.note]);
	expect(errors).toEqual([]);
});

// #40 Live lectures: silent chunks are not sent as speech, and three new transcribed chunks trigger
// another automatic review of an unchanged note, never sooner than 90 seconds after the last one.
test('live feedback skips silent chunks and re-reviews an unchanged note after three new chunks', async ({ page }) => {
	await page.clock.install();
	const bodies: { note: string; transcript: { index: number; text: string }[] }[] = [];
	await page.route(`**${path}`, async (route) => {
		bodies.push(route.request().postDataJSON());
		await route.fulfill({ json: { data: { items: [] }, source: 'gemini' } });
	});
	await page.goto('/lecture/1');
	const section = page.locator('[data-component="NoteFeedback"]');
	await section.evaluate((element) => {
		element.insertAdjacentHTML('beforebegin', `<ol data-test-transcript>
			<li id="chunk-0" data-chunk-slide="2"><span data-range>00:00–00:30</span><p data-chunk-text>프로세스는 실행 중인 프로그램이에요.</p></li>
			<li id="chunk-1" data-chunk-slide="2" data-chunk-silent="1"><span data-range>00:28–00:58</span><p data-chunk-text>이 구간에서 말소리가 들리지 않았어요.</p></li>
		</ol>`);
	});
	const note = '프로세스는 실행 중인 프로그램이다.';
	await page.getByPlaceholder(placeholder).fill(note);
	await section.getByRole('button', { name: '피드백 받기' }).click();
	await expect.poll(() => bodies.length).toBe(1);
	expect(bodies[0].transcript.map(({ index }) => index)).toEqual([0]);
	await expect(section.locator('[data-feedback-status]')).toHaveText('지금 필기에 추가할 피드백이 없어요.');

	const addChunk = (index: number) => section.evaluate((_, i) => {
		document.querySelector('[data-test-transcript]')!.insertAdjacentHTML('beforeend',
			`<li id="chunk-${i}" data-chunk-slide="3"><span data-range>0${i}:00–0${i}:30</span><p data-chunk-text>${i}번째 구간 설명이에요.</p></li>`);
		document.dispatchEvent(new CustomEvent('lecture:chunk'));
	}, index);
	await addChunk(2);
	await addChunk(3);
	await page.clock.runFor(120_000);
	expect(bodies).toHaveLength(1);

	// The third new chunk arrives after the interval: the unchanged note is reviewed right away.
	await addChunk(4);
	await page.clock.runFor(1000);
	await expect.poll(() => bodies.length).toBe(2);
	expect(bodies[1].note).toBe(note);
	expect(bodies[1].transcript.map(({ index }) => index)).toEqual([0, 2, 3, 4]);
	await page.clock.runFor(180_000);
	expect(bodies).toHaveLength(2);
});

test('feedback corrections append once and hidden cards can be restored', async ({ page }, testInfo) => {
	const errors = trackConsoleErrors(page);
	const section = await openSample(page);
	const note = page.getByPlaceholder(placeholder);
	const submit = section.getByRole('button', { name: '피드백 받기' });
	const feedbackCalls: string[] = [];
	page.on('request', (request) => {
		if (new URL(request.url()).pathname === path && request.method() === 'POST') {
			feedbackCalls.push(request.postData() ?? '');
		}
	});

	await section.getByRole('button', { name: '예시 필기 불러오기' }).click();
	await submit.click();
	const hide = section.getByRole('button', { name: '숨기기', exact: true });
	await expect(hide).toHaveCount(sample.items.length);
	for (const _ of sample.items) await hide.first().click();

	const restore = section.getByRole('button', { name: `숨긴 피드백 ${sample.items.length}개 다시 보기` });
	await expect(restore).toBeVisible();
	await expect(hide).toHaveCount(0);
	await submit.click();
	await expect(section.getByRole('status')).toContainText('이미 확인한 필기예요.');
	await expect(hide).toHaveCount(sample.items.length);
	await expect(restore).toHaveCount(0);
	expect(feedbackCalls).toHaveLength(1);

	const correction = section.getByRole('article').filter({
		has: page.getByRole('heading', { name: '스레드는 코드와 힙을 공유한다' }),
	});
	await correction.getByRole('button', { name: '필기에 반영' }).click();
	await expect(note).toHaveValue(`${sample.note}\n스레드는 코드와 힙을 공유한다.`);
	await expect(correction.getByRole('button', { name: '반영됨' })).toBeDisabled();
	await correction.getByRole('button', { name: '숨기기' }).click();
	await section.getByRole('button', { name: '숨긴 피드백 1개 다시 보기' }).click();
	await expect(correction.getByRole('button', { name: '반영됨' })).toBeDisabled();
	await expect(note).toHaveValue(`${sample.note}\n스레드는 코드와 힙을 공유한다.`);
	await correction.screenshot({ path: testInfo.outputPath('feedback-applied-desktop.png') });
	await page.setViewportSize({ width: 390, height: 844 });
	await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	await correction.screenshot({ path: testInfo.outputPath('feedback-applied-mobile.png') });
	expect(errors).toEqual([]);
});

// #64 Evidence links are chips with a >= 32px touch target at 390px and say what they are.
test('evidence links are 32px chips at 390px with a 근거 name for screen readers', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	const section = await openSample(page);
	await section.getByRole('button', { name: '예시 필기 불러오기' }).click();
	await section.getByRole('button', { name: '피드백 받기' }).click();
	const links = section.getByRole('list', { name: '근거' }).getByRole('link');
	await expect(links.first()).toBeVisible();
	const heights = await links.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().height));
	expect(heights.length).toBeGreaterThan(0);
	expect(Math.min(...heights)).toBeGreaterThanOrEqual(32);
	await expect(section.getByRole('link', { name: '근거: 슬라이드 6' }).first()).toBeVisible();
	await expect(section.getByRole('link', { name: '근거: 전사 01:03' }).first()).toBeVisible();
	if (process.env.A11Y_SCREENSHOTS === '1') {
		await links.first().scrollIntoViewIfNeeded();
		await section.screenshot({ path: 'docs/screenshots/evidence-chips-mobile.png' });
	}
});

// #78 A new recording clears the transcript, so three chunks of it trigger a review again.
test('a new recording resets the chunk count for automatic re-review', async ({ page }) => {
	await page.clock.install();
	const bodies: { transcript: { index: number }[] }[] = [];
	await page.route(`**${path}`, async (route) => {
		bodies.push(route.request().postDataJSON());
		await route.fulfill({ json: { data: { items: [] }, source: 'gemini' } });
	});
	await page.goto('/lecture/1');
	const section = page.locator('[data-component="NoteFeedback"]');
	const setChunks = (indexes: number[], started: boolean) => section.evaluate((element, [list, restart]) => {
		document.querySelector('[data-test-transcript]')?.remove();
		element.insertAdjacentHTML('beforebegin', `<ol data-test-transcript>${(list as number[]).map((i) =>
			`<li id="chunk-${i}" data-chunk-slide="2"><span data-range>0${i}:00–0${i}:30</span><p data-chunk-text>${i}번째 구간이에요.</p></li>`).join('')}</ol>`);
		if (restart) document.dispatchEvent(new CustomEvent('lecture:recording-start'));
		for (let n = 0; n < (list as number[]).length; n++) document.dispatchEvent(new CustomEvent('lecture:chunk'));
	}, [indexes, started] as const);

	// First recording: five chunks, then a review covers them.
	await setChunks([0, 1, 2, 3, 4], false);
	await page.getByPlaceholder(placeholder).fill('프로세스는 실행 중인 프로그램이다.');
	await section.getByRole('button', { name: '피드백 받기' }).click();
	await expect.poll(() => bodies.length).toBe(1);

	// Second recording: only three chunks so far — fewer than before, but three new ones.
	await page.clock.runFor(91_000);
	await setChunks([0, 1, 2], true);
	await page.clock.runFor(1000);
	await expect.poll(() => bodies.length).toBe(2);
	expect(bodies[1].transcript.map(({ index }) => index)).toEqual([0, 1, 2]);
});
