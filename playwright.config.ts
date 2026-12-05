import { defineConfig, devices } from '@playwright/test';

// E2E runs against the built Worker served by `npm run preview` (workerd),
// so the form -> D1 -> list flow is exercised in the real runtime (#7).
// Order in CI and locally: `npm run db:migrate:local` -> `npm run build` -> `npm run test:e2e`.
// The shared port is 4321. E2E_PORT overrides it only for machines where 4321
// cannot be bound (e.g. a Windows excluded port range); CI never sets it.
const PORT = Number(process.env.E2E_PORT ?? 4321);
const baseURL = `http://localhost:${PORT}`;
const isCI = !!process.env.CI;

export default defineConfig({
	testDir: './tests/e2e',
	outputDir: './test-results',
	// The specs share one local D1 database: run them in order, one at a time.
	fullyParallel: false,
	workers: 1,
	forbidOnly: isCI,
	// One retry everywhere so a failure always leaves a trace in the report.
	retries: 1,
	globalTimeout: 5 * 60 * 1000,
	timeout: 30 * 1000,
	expect: { timeout: 5 * 1000 },
	reporter: isCI
		? [['github'], ['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
		: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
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
	webServer: {
		command: process.env.E2E_PORT ? `npx astro preview --port ${PORT}` : 'npm run preview',
		url: baseURL,
		reuseExistingServer: !isCI,
		timeout: 120 * 1000,
		stdout: 'pipe',
		stderr: 'pipe',
	},
});
