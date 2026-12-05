import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEEDBACK_BODY_MAX_BYTES, FeedbackBodyTooLarge, readFeedbackBody } from '../../src/lib/feedback-request.ts';

const url = 'http://localhost/api/lectures/1/feedback';
const encoder = new TextEncoder();

test('reads Korean notes and accepts a body exactly at the byte limit', async () => {
	const json = JSON.stringify({ note: '문맥 교환과 스레드' });
	const padding = ' '.repeat(FEEDBACK_BODY_MAX_BYTES - encoder.encode(json).byteLength);
	const request = new Request(url, { method: 'POST', body: json + padding });
	assert.deepEqual(await readFeedbackBody(request), { note: '문맥 교환과 스레드' });
});

test('rejects an oversized Content-Length before reading', async () => {
	const request = new Request(url, {
		method: 'POST',
		headers: { 'content-length': String(FEEDBACK_BODY_MAX_BYTES + 1) },
		body: '{"note":"문맥 교환"}',
	});
	await assert.rejects(readFeedbackBody(request), FeedbackBodyTooLarge);
	assert.equal(request.bodyUsed, false);
});

test('rejects oversized streamed bytes with an absent or understated Content-Length', async () => {
	const bytes = encoder.encode('가'.repeat(3000));
	for (const headers of [{}, { 'content-length': '100' }]) {
		let cancelled = false;
		const body = new ReadableStream({
			start(controller) {
				controller.enqueue(bytes);
				controller.enqueue(bytes);
			},
			cancel() { cancelled = true; },
		});
		const request = new Request(url, { method: 'POST', headers, body, duplex: 'half' } as RequestInit & { duplex: 'half' });
		await assert.rejects(readFeedbackBody(request), FeedbackBodyTooLarge);
		assert.equal(cancelled, true);
	}
});
