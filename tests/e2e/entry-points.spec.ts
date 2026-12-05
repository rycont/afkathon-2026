import { expect, test } from '@playwright/test';
import { sameOriginHeaders } from './helpers';

test('the study workspace opens the actual lecture and keeps the example discoverable at 390px', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	await expect(page.getByRole('heading', { name: '학습 공간', level: 1 })).toBeVisible();
	const example = page.getByRole('link', { name: '예시 데이터로 체험하기' });
	await expect(example).toBeInViewport();
	await expect(page.getByRole('link', { name: '운영체제 과목 위키 열기' })).toHaveAttribute('href', '/courses/os/wiki');
	await page.getByRole('link', { name: /마이크로 수업 듣기/ }).click();
	await expect(page).toHaveURL(/\/lecture\/1$/);
	await expect(page.getByRole('button', { name: '수업 듣기 시작' })).toBeVisible();
	await expect(page.getByRole('button', { name: '예시 필기 불러오기' })).toHaveCount(0);
});

// #49: the human-only features (microphone, lecture PDF, note photo) are visible from the first
// screen and the sample lecture, and each one answers in the browser.

test('home and the sample lecture link to the microphone, PDF, and note-photo features', async ({ page }) => {
	for (const url of ['/', '/lecture/1?sample=1']) {
		await page.goto(url);
		const start = page.getByTestId('own-lecture-start');
		await expect(start.getByRole('link', { name: /마이크로 수업 듣기/ })).toHaveAttribute('href', '/lecture/1');
		await expect(start.getByRole('link', { name: /강의 PDF로 예습 만들기/ })).toHaveAttribute('href', '/lecture/1#pdf-preprocess');
		await expect(start.getByRole('link', { name: /필기 사진으로 피드백 받기/ })).toHaveAttribute('href', '/lecture/1#note-feedback-title');
	}
});

test('the lecture page offers recording, PDF preprocessing, and note photos', async ({ page }) => {
	await page.goto('/lecture/1');
	await expect(page.getByRole('button', { name: '수업 듣기 시작' })).toBeVisible();
	await expect(page.getByRole('button', { name: '필기 사진으로 입력' })).toBeVisible();

	// Without a Gemini key the server keeps the existing previews and says so.
	const pdf = page.locator('#pdf-preprocess');
	await expect(pdf.getByRole('button', { name: '강의 PDF 올리기' })).toBeVisible();
	await pdf.locator('input[type="file"]').setInputFiles({
		name: 'week01.pdf',
		mimeType: 'application/pdf',
		buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
	});
	await expect(pdf.getByRole('status')).toHaveText(/기존 예습 내용을 그대로 두었어요|핵심 개념과 예습 질문을 새로 만들었어요/);

	await pdf.locator('input[type="file"]').setInputFiles({
		name: 'notes.txt', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf'),
	});
	await expect(pdf.getByRole('status')).toHaveText('PDF 파일이 아니에요. 강의 자료 PDF를 골라 주세요.');
});

test('a note photo that cannot be read keeps the note and explains why', async ({ page }) => {
	await page.goto('/lecture/1');
	const note = page.getByPlaceholder('수업을 들으며 필기를 적어 보세요');
	await note.fill('PCB: 프로세스 정보');
	await page.locator('[data-note-photo-input]').setInputFiles({
		name: 'note.png', mimeType: 'image/png', buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47]),
	});
	await expect(page.getByRole('alert')).toContainText('사진에서 필기를 읽지 못했어요');
	await expect(note).toHaveValue('PCB: 프로세스 정보');
});

test('the note photo API accepts only images', async ({ request, baseURL }) => {
	const response = await request.post('/api/notes/transcribe', {
		headers: { ...sameOriginHeaders(baseURL), 'content-type': 'text/plain' },
		data: 'hello',
	});
	expect(response.status()).toBe(415);
	expect((await response.json()).error).toContain('사진만 올릴 수 있어요');
});
