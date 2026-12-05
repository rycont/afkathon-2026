import { readdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';

// #19 과목 위키: 예시 데이터로 목록·상세가 보이고, 수정한 내용이 새로고침 후에도 유지된다.
test('course wiki: list, detail, edit persists across reload', async ({ page }) => {
	const errors: string[] = [];
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

	await page.goto('/courses/os/wiki');
	await expect(page.getByRole('heading', { name: '운영체제 과목 위키' })).toBeVisible();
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

	// #37 The OKF export carries the edit alongside every bundled entry, like the wiki pages.
	const response = await page.request.get('/api/courses/os/okf');
	const { files } = await response.json() as { files: { path: string; content: string }[] };
	expect(files.find(({ path }) => path === 'course/concepts/pcb.md')?.content).toContain(marker);
	const bundle = new URL('../../src/data/sample/wiki/after-week01/course/concepts/', import.meta.url);
	for (const name of readdirSync(bundle).filter((file) => file !== 'index.md')) {
		expect(files.map(({ path }) => path)).toContain(`course/concepts/${name}`);
	}
});

// #36 다른 탭의 저장(또는 수업 종료 병합)을 덮어쓰지 않고, 목록 설명이 고친 본문을 따른다.
test('a stale wiki edit is refused with the draft kept, and the list shows the edited description', async ({ browser }) => {
	const context = await browser.newContext();
	const errors: string[] = [];
	context.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
	const url = '/courses/os/wiki/concepts/process-state?edit=1';
	const textareaOf = (page: import('@playwright/test').Page) =>
		page.getByPlaceholder('개념 설명을 고쳐 쓰세요', { exact: false });

	const first = await context.newPage();
	const second = await context.newPage();
	await first.goto(url);
	await second.goto(url);

	const winner = `다른 탭에서 먼저 저장한 설명 ${Date.now()}`;
	await textareaOf(second).fill(winner);
	await second.getByTestId('wiki-save-button').click();
	await expect(second.getByTestId('wiki-saved')).toBeVisible();

	const stale = `오래된 화면에서 고친 설명 ${Date.now()}`;
	await textareaOf(first).fill(stale);
	await first.getByTestId('wiki-save-button').click();
	await expect(first.getByTestId('wiki-edit-error')).toContainText('그사이 이 항목이 바뀌었어요');
	await expect(first.getByTestId('wiki-stale-draft')).toContainText(stale);
	await expect(textareaOf(first)).toHaveValue(winner);

	// Saving again from the refreshed form succeeds and drives the list description.
	await textareaOf(first).fill(`${stale}\n\n# 보충\n\n- 준비 상태에서 CPU를 기다린다`);
	await first.getByTestId('wiki-save-button').click();
	await expect(first.getByTestId('wiki-saved')).toBeVisible();
	await first.goto('/courses/os/wiki');
	const card = first.getByTestId('wiki-item').filter({
		has: first.getByRole('link', { name: '프로세스 상태', exact: true }),
	}).first();
	await expect(card).toContainText(stale);

	expect(errors).toEqual([]);
	await context.close();
});

// #63 공개 예시 위키의 수정은 고친 브라우저에서만 보이고, 새 방문자에게는 시드 내용이 보인다.
test('sample wiki edits stay in the editing browser and are hidden from a new visitor', async ({ browser }) => {
	const url = '/courses/os/wiki/concepts/thread';
	const marker = `이 브라우저에서만 보이는 수정 ${Date.now()}`;

	const editor = await browser.newContext();
	const page = await editor.newPage();
	await page.goto(`${url}?edit=1`);
	const textarea = page.getByPlaceholder('개념 설명을 고쳐 쓰세요', { exact: false });
	await textarea.fill(`${await textarea.inputValue()}\n\n- ${marker}`);
	await page.getByTestId('wiki-save-button').click();
	await expect(page.getByTestId('wiki-saved')).toBeVisible();
	await page.reload();
	await expect(page.getByTestId('wiki-body')).toContainText(marker);

	const visitor = await browser.newContext();
	const fresh = await visitor.newPage();
	await fresh.goto(url);
	await expect(fresh.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(fresh.getByTestId('wiki-body')).not.toContainText(marker);
	await fresh.goto('/courses/os/wiki');
	await expect(fresh.getByTestId('wiki-item').first()).toBeVisible();
	await expect(fresh.locator('main')).not.toContainText(marker);

	await editor.close();
	await visitor.close();
});

// #47 Evidence opens inside the app (the sample lecture), never a bare mp3 player or SVG file.
test('wiki evidence links open the sample lecture instead of raw mp3 or svg files', async ({ page }) => {
	await page.goto('/courses/os/wiki/concepts/pcb');
	const links = page.getByTestId('wiki-evidence').getByRole('link');
	await expect(links.first()).toBeVisible();
	for (const href of await links.evaluateAll((items) => items.map((item) => item.getAttribute('href') ?? ''))) {
		expect(href).not.toMatch(/\.(mp3|svg)(#.*)?$/);
	}
	await page.getByTestId('wiki-evidence').getByRole('link', { name: '1주차 강의 00:32' }).click();
	await expect(page).toHaveURL(/\/lecture\/1\?sample=1#chunk-1$/);
	await expect(page.locator('[data-component="NoteFeedback"]')).toBeVisible();
});

test('a slide preview evidence link selects that slide in the lecture viewer', async ({ page }) => {
	await page.goto('/lecture/1?sample=1');
	await page.getByRole('link', { name: '근거 · 슬라이드 3' }).click();
	await expect(page).toHaveURL(/#slide-3$/);
	await expect(page.locator('figure#slide-3')).toBeVisible();
});

// #70 Text that arrived in a broken encoding (U+FFFD) is refused instead of reaching the shared wiki.
test('a wiki edit containing broken characters is refused with a correction hint', async ({ page }) => {
	await page.goto('/courses/os/wiki/concepts/process?edit=1');
	const textarea = page.getByPlaceholder('개념 설명을 고쳐 쓰세요', { exact: false });
	const original = await textarea.inputValue();
	await textarea.fill(`# ��\n\n${original}`);
	await page.getByTestId('wiki-save-button').click();
	await expect(page.getByTestId('wiki-edit-error')).toContainText('글자가 깨진 채로 전송됐습니다');
	await page.goto('/courses/os/wiki/concepts/process');
	await expect(page.getByTestId('wiki-body')).not.toContainText('�');
});

test('the wiki shows which week 1 concepts come back in week 2 (#62)', async ({ page }) => {
	await page.goto('/courses/os/wiki');
	const pcb = page.getByTestId('wiki-item').filter({ hasText: '프로세스 제어 블록(PCB)' });
	await expect(pcb.getByTestId('wiki-later-week')).toHaveText('2주차에 다시 등장');
	const thread = page.getByTestId('wiki-item').filter({ hasText: '스레드(Thread)' });
	await expect(thread.getByTestId('wiki-later-week')).toHaveCount(0);

	await pcb.getByRole('link', { name: '프로세스 제어 블록(PCB)' }).click();
	const later = page.getByTestId('wiki-later-week');
	await expect(later).toContainText('2주차 CPU 스케줄링에서 다시 나와요. 이어지는 개념: CPU 스케줄러');
	await later.getByRole('link', { name: 'CPU 스케줄링' }).click();
	await expect(page).toHaveURL(/\/lecture\/2\?sample=1#week-connections$/);
	await expect(page.getByTestId('week-connections')).toBeInViewport();
});

test('wiki detail presents an accessible heading order and one set of related concepts', async ({ page }, testInfo) => {
	await page.goto('/courses/os/wiki/concepts/pcb');
	const body = page.getByTestId('wiki-body');
	await expect(body.getByRole('heading', { name: '정의', level: 2 })).toBeVisible();
	await expect(page.getByRole('heading', { name: '관련 개념', exact: true })).toHaveCount(1);

	const reference = body.getByRole('link', { name: '근거 1 · 슬4 · 00:32' });
	await reference.click();
	await expect(page).toHaveURL(/#src-w1-t32$/);
	const entry = page.getByTestId('wiki-evidence').locator('#src-w1-t32');
	await expect(entry).toHaveText('1주차 강의 00:32, 슬라이드 4');
	await expect(entry.getByRole('link')).toHaveAttribute('href', /\/lecture\/1\?sample=1/);

	await page.goto('/courses/os/wiki/concepts/pcb');
	await page.screenshot({ path: testInfo.outputPath('wiki-evidence-desktop.png'), fullPage: true });
	await page.setViewportSize({ width: 390, height: 844 });
	await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
	await page.screenshot({ path: testInfo.outputPath('wiki-evidence-mobile.png'), fullPage: true });
});

// #76 The numeric course URL is the same sample course: edits stay per visitor, and the hidden
// course that stores visitors' copies is never served.
test('numeric course URLs neither write the shared wiki nor expose visitor copies', async ({ browser }) => {
	const { execFileSync } = await import('node:child_process');
	const courseId = (slug: string) => {
		const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command',
			`SELECT id FROM courses WHERE slug = '${slug}'`], { encoding: 'utf8' });
		return (JSON.parse(out)[0].results[0] as { id: number } | undefined)?.id;
	};
	const os = courseId('os');
	expect(os).toBeDefined();

	const editor = await browser.newContext();
	const page = await editor.newPage();
	const marker = `숫자 경로에서 고친 내용 ${Date.now()}`;
	await page.goto(`/courses/${os}/wiki/concepts/multithreading?edit=1`);
	const textarea = page.getByPlaceholder('개념 설명을 고쳐 쓰세요', { exact: false });
	await textarea.fill(`${await textarea.inputValue()}\n\n- ${marker}`);
	await page.getByTestId('wiki-save-button').click();
	await expect(page.getByTestId('wiki-saved')).toBeVisible();
	await expect(page.getByTestId('wiki-body')).toContainText(marker);
	expect((await editor.cookies()).some(({ name }) => name === 'wiki_visitor')).toBe(true);

	const visitor = await browser.newContext();
	const fresh = await visitor.newPage();
	await fresh.goto('/courses/os/wiki/concepts/multithreading');
	await expect(fresh.getByTestId('wiki-body')).not.toContainText(marker);

	const hidden = courseId('os-visitor');
	expect(hidden).toBeDefined();
	for (const path of [`/courses/${hidden}/wiki`, '/courses/os-visitor/wiki']) {
		expect((await fresh.goto(path))?.status(), path).toBe(404);
	}
	await editor.close();
	await visitor.close();
});
