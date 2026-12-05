import assert from 'node:assert/strict';
import { test } from 'node:test';
import { retryChunkUpload } from '../../src/lib/listen-retry.ts';

test('retries a transient HTTP failure and a network failure for the same upload', async () => {
	let attempts = 0;
	let retryNotices = 0;
	const delays: number[] = [];
	const response = await retryChunkUpload(async () => {
		attempts++;
		if (attempts === 1) return new Response(null, { status: 503 });
		if (attempts === 2) throw new TypeError('Network failed');
		return new Response(null, { status: 200 });
	}, () => { retryNotices++; }, async (ms) => { delays.push(ms); });
	assert.equal(response.status, 200);
	assert.equal(attempts, 3);
	assert.equal(retryNotices, 2);
	assert.deepEqual(delays, [300, 800]);
});

test('does not retry a validation error and stops after two retries', async () => {
	const unexpectedRetry = () => assert.fail('Unexpected retry');
	await retryChunkUpload(async () => new Response(null, { status: 400 }), unexpectedRetry);
	let attempts = 0;
	const response = await retryChunkUpload(async () => {
		attempts++;
		return new Response(null, { status: 503 });
	}, () => {}, async () => {});
	assert.equal(response.status, 503);
	assert.equal(attempts, 3);
});
