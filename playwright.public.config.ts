import { defineConfig, devices } from '@playwright/test';

// Post-deploy smoke (#32): the judge flow runs against the URL CI just deployed,
// so it needs a deployed origin and must not start a local server.
// Usage: PUBLIC_URL=https://... npx playwright test --config playwright.public.config.ts
const baseURL = process.env.PUBLIC_URL?.trim() ?? '';
if (!baseURL) throw new Error('PUBLIC_URL is required for the public smoke run.');

const isCI = !!process.env.CI;

export default defineConfig({
	testDir: './tests/smoke',
	outputDir: './public-smoke/results',
	fullyParallel: false,
	workers: 1,
	forbidOnly: isCI,
	// A cold Worker or a CDN miss can make the first request slow; two retries keep
	// flakiness out of the verdict while still failing a real regression.
	retries: 2,
	timeout: 3 * 60 * 1000,
	globalTimeout: 10 * 60 * 1000,
	reporter: isCI
		? [['github'], ['list'], ['html', { open: 'never', outputFolder: 'public-smoke/report' }]]
		: [['list'], ['html', { open: 'never', outputFolder: 'public-smoke/report' }]],
	use: {
		baseURL,
		trace: 'on-first-retry',
		screenshot: 'only-on-failure',
		locale: 'ko-KR',
	},
	projects: [
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'] },
		},
	],
});
