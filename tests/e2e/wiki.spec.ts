import { expect, test } from '@playwright/test';

// #19 코스 위키: 예시 데이터로 목록·상세가 보이고, 수정한 내용이 새로고침 후에도 유지된다.
test('course wiki: list, detail, edit persists across reload', async ({ page }) => {
	const errors: string[] = [];
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

	await page.goto('/courses/os/wiki');
	await expect(page.getByRole('heading', { name: '운영체제 코스 위키' })).toBeVisible();
	await expect(page.getByTestId('wiki-item').first()).toBeVisible();
	await expect(page.getByTestId('wiki-week-1')).toContainText('1주차');

	await page.getByRole('link', { name: '프로세스 제어 블록(PCB)' }).click();
	await expect(page.getByRole('heading', { name: '프로세스 제어 블록(PCB)', level: 1 })).toBeVisible();
	await expect(page.getByTestId('wiki-evidence')).toContainText('1주차 강의 00:32');

	const marker = `직접 확인: PCB는 문맥 교환 때 저장된다 ${Date.now()}`;
	await page.getByTestId('wiki-edit-button').click();
	const textarea = page.getByPlaceholder('개념 설명을 고쳐 쓰세요', { exact: false });
	await expect(textarea).toBeVisible();
	await textarea.fill(`${await textarea.inputValue()}\n\n- ${marker}`);
	await page.getByTestId('wiki-save-button').click();

	await expect(page.getByTestId('wiki-saved')).toBeVisible();
	await page.reload();
	await expect(page.getByTestId('wiki-body')).toContainText(marker);
	await expect(page.getByTestId('wiki-edited-at')).toContainText('마지막 수정');
	expect(errors).toEqual([]);
});
