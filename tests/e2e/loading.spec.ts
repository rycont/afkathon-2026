import { expect, test } from '@playwright/test';
import { trackConsoleErrors } from './helpers';

// #65: slow responses show skeleton cards; a finished class offers '다시 정리하기'.
test('slow feedback and finish show skeletons, then the finish button steps down', async ({ page }) => {
	const errors = trackConsoleErrors(page);
	const delay = async (route: import('@playwright/test').Route) => {
		const response = await route.fetch();
		await new Promise((resolve) => setTimeout(resolve, 1_500));
		await route.fulfill({ response });
	};
	await page.route('**/api/lectures/1/feedback**', delay);
	await page.route('**/api/lectures/1/finish', delay);
	await page.goto('/lecture/1?sample=1');

	const feedback = page.locator('[data-component="NoteFeedback"]');
	await page.getByPlaceholder('수업을 들으며 필기를 적어 보세요').fill('스레드는 코드와 힙을 공유한다.');
	await feedback.getByRole('button', { name: '피드백 받기' }).click();
	await expect(feedback.locator('[data-feedback-skeleton]')).toBeVisible();
	await expect(feedback.locator('[data-feedback-skeleton]')).toBeHidden({ timeout: 15_000 });

	const finish = page.locator('[data-component="FinishClass"]');
	await finish.getByRole('button', { name: '수업 종료 · 위키 업데이트' }).click();
	await expect(finish.locator('[data-skeleton]')).toBeVisible();
	await expect(finish.getByRole('status')).toHaveText('수업 정리가 완료되었습니다.', { timeout: 15_000 });
	await expect(finish.locator('[data-skeleton]')).toBeHidden();
	const again = finish.getByRole('button', { name: '다시 정리하기' });
	await expect(again).toBeEnabled();
	await expect(again).toHaveAttribute('data-variant', 'secondary');
	expect(errors).toEqual([]);
});
