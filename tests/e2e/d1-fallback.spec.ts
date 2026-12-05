import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { trackConsoleErrors } from './helpers';

// #38 A failing D1 read must not take down the sample lecture pages: they fall back to the bundle.
// The preview Worker reads the same local D1 that `wrangler d1 execute --local` changes, so renaming
// a table makes every read of it fail until it is renamed back.
function d1(sql: string) {
	execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', sql], { stdio: 'pipe' });
}

async function withTableOffline(table: string, run: () => Promise<void>) {
	d1(`ALTER TABLE ${table} RENAME TO ${table}_offline`);
	try {
		await run();
	} finally {
		d1(`ALTER TABLE ${table}_offline RENAME TO ${table}`);
	}
}

test('week 2 connections and the wiki still render from the bundle when D1 concept reads fail', async ({ page }) => {
	test.setTimeout(60_000);
	const errors = trackConsoleErrors(page);
	await withTableOffline('concepts', async () => {
		const response = await page.goto('/lecture/2?sample=1');
		expect(response?.status()).toBe(200);
		await expect(page.getByTestId('week-connection')).toHaveCount(4);

		const wiki = await page.goto('/courses/os/wiki/concepts/pcb');
		expect(wiki?.status()).toBe(200);
		await expect(page.getByRole('heading', { name: '프로세스 제어 블록(PCB)', level: 1 })).toBeVisible();
	});
	expect(errors).toEqual([]);
});

test('the lecture page keeps the bundled slide previews when D1 slide reads fail', async ({ page }) => {
	test.setTimeout(60_000);
	await withTableOffline('slides', async () => {
		const response = await page.goto('/lecture/1');
		expect(response?.status()).toBe(200);
		await expect(page.locator('[data-component="SlidePreview"] article').first()).toBeVisible();
	});
});
