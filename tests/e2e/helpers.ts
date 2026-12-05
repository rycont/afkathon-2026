import { expect, type APIRequestContext, type Page } from '@playwright/test';

export type Idea = {
	id: number;
	title: string;
	notes: string | null;
	createdAt: number;
};

export const API_PATH = '/api/ideas';

/** A suffix that keeps each run's rows distinguishable in the shared D1 database. */
export function uniqueSuffix(): string {
	return `${Date.now().toString(36)}${Math.floor(Math.random() * 1296)
		.toString(36)
		.padStart(2, '0')}`;
}

/**
 * Astro rejects cross-site form posts (security.checkOrigin), and Playwright's
 * request context sends no Origin header on its own, so API calls set it.
 */
export function sameOriginHeaders(baseURL: string | undefined): Record<string, string> {
	return { Origin: new URL(baseURL ?? 'http://localhost:4321').origin };
}

/** Reads every idea back from D1 through the real endpoint. */
export async function fetchIdeas(request: APIRequestContext): Promise<Idea[]> {
	const response = await request.get(API_PATH);
	expect(response.status(), 'GET /api/ideas status').toBe(200);
	expect(response.headers()['content-type'] ?? '').toContain('application/json');
	const body = (await response.json()) as { data: Idea[] };
	expect(Array.isArray(body.data), 'GET /api/ideas returns {"data": [...]}').toBe(true);
	return body.data;
}

/** Collects console errors and uncaught page errors for a zero-error assertion. */
export function trackConsoleErrors(page: Page): string[] {
	const errors: string[] = [];
	page.on('console', (message) => {
		if (message.type() === 'error') errors.push(message.text());
	});
	page.on('pageerror', (error) => errors.push(error.message));
	return errors;
}

/** Fills the board form and submits it, then waits for the redirect back to `/`. */
export async function submitIdeaForm(page: Page, title: string, notes: string): Promise<void> {
	await page.getByTestId('idea-title-input').fill(title);
	await page.getByTestId('idea-notes-input').fill(notes);
	await Promise.all([
		page.waitForResponse(
			(response) =>
				new URL(response.url()).pathname === API_PATH &&
				response.request().method() === 'POST',
		),
		page.getByTestId('idea-submit-button').click(),
	]);
	await page.waitForURL((url) => url.pathname === '/');
}
