import type { Page } from '@playwright/test';

/** Collects console errors and uncaught page errors for a zero-error assertion. */
export function trackConsoleErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	page.on('pageerror', (error) => errors.push(error.message));
	return errors;
}

/**
 * Astro rejects cross-site POSTs (security.checkOrigin), and Playwright's request
 * context sends no Origin header on its own, so direct API calls set it.
 */
export function sameOriginHeaders(baseURL: string | undefined): Record<string, string> {
	return { Origin: new URL(baseURL ?? 'http://localhost:4321').origin };
}
