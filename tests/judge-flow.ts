import { expect, type Locator, type Page } from '@playwright/test';

// Judge-bot core flow (AGENTS.md > Product > "Core flow for the judge bot", #20).
// Only what the bot can do: click links/buttons, type into inputs found by placeholder.
// Shared by the local preview run (#20) and the public deployment smoke (#32).
// Runs without GEMINI_API_KEY, so every AI step must come from the cached fallback.
export const INTERACTIVE = 'a[href], button, input, textarea, select, [tabindex], [role=button]';

/** The bot only sees the first 60 interactive elements (hidden ones included). */
export async function expectWithinFirst60(target: Locator) {
	await expect(target).toBeVisible();
	const index = await target.evaluate(
		(element, selector) => [...document.querySelectorAll(selector)].indexOf(element),
		INTERACTIVE,
	);
	expect(index, `${target} position among interactive elements`).toBeGreaterThanOrEqual(0);
	expect(index, `${target} position among interactive elements`).toBeLessThan(60);
}

export async function startSample(page: Page) {
	await page.goto('/');
	const start = page.getByRole('link', { name: '예시 데이터로 체험하기' });
	await expectWithinFirst60(start);
	await start.click();
	await page.waitForURL(/\/lecture\/1/);
}

/** Runs all three submitted steps and returns the evidence link on the result screen. */
export async function runJudgeFlow(page: Page) {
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
	// #85: the confirmation is on screen right after finishing, not scrolled past.
	await expect(page.getByText('수업 정리가 완료되었습니다.')).toBeInViewport();
	const wiki = page.getByRole('region', { name: '과목 위키', exact: true });
	await expect(wiki.getByRole('listitem').first()).toBeVisible();
	const quiz = page.getByRole('region', { name: '복습 퀴즈 3문항' });
	await expect(quiz).toBeVisible();
	await expect(quiz.locator('[data-questions] > li')).toHaveCount(3);
	// #84: every quiz control stays inside the bot's first 60 elements.
	await expectWithinFirst60(quiz.getByRole('button', { name: '정답과 근거 보기' }).last());
	await expect(page.getByRole('heading', { name: '2주차 미리보기: 1주차와 연결되는 개념' })).toBeVisible();
	const firstConnection = page.locator('[data-connections] > li').first();
	await expectWithinFirst60(firstConnection.getByRole('link', { name: '프로세스 상태' }));
	const week2Evidence = firstConnection.getByRole('link', { name: '2주차 슬라이드 2' });
	await expectWithinFirst60(week2Evidence);

	await page.waitForLoadState('networkidle');
	return { quiz, firstConnection, week2Evidence };
}

/** Opens the first connection's week 2 transcript evidence and checks the slide it lands on. */
export async function openWeek2Evidence(page: Page, week2Evidence: Locator) {
	await week2Evidence.click();
	await expect(page).toHaveURL(/\/lecture\/2\?sample=1#slide-2$/);
	await expect(page.locator('#slide-2')).toHaveAttribute('aria-current', 'true');
}

export async function expectNoHorizontalOverflow(page: Page, label: string) {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
	);
	expect(overflow, `horizontal overflow at 390px on ${label}`).toBeLessThanOrEqual(0);
}
