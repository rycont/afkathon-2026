import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { clearMemo, generateJson, type GeminiConfig } from '../../src/lib/gemini.ts';

const fallback = { items: ['cached'] };
const opts = { task: 'feedback', parts: [{ text: 'note' }], fallback };

function geminiReply(text: string, status = 200): Response {
	return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status });
}

function config(fetchImpl: typeof fetch): GeminiConfig {
	return { apiKey: 'test-key', model: 'test-model', fetch: fetchImpl };
}

beforeEach(() => clearMemo());

test('returns the fallback without calling Gemini when no key is set', async () => {
	let called = false;
	const result = await generateJson(opts, { model: 'm', fetch: async () => ((called = true), geminiReply('{}')) });
	assert.deepEqual(result.data, fallback);
	assert.equal(result.source, 'fallback');
	assert.equal(called, false);
});

test('preferCache skips Gemini even with a key', async () => {
	let called = false;
	const result = await generateJson(
		{ ...opts, preferCache: true },
		config(async () => ((called = true), geminiReply('{}'))),
	);
	assert.equal(result.source, 'fallback');
	assert.equal(called, false);
});

test('parses the model JSON and sends key, model, and schema', async () => {
	let request: { url: string; init?: RequestInit } | undefined;
	const schema = { type: 'object' };
	const result = await generateJson(
		{ ...opts, schema },
		config(async (url, init) => {
			request = { url: String(url), init };
			return geminiReply('{"items":["live"]}');
		}),
	);
	assert.deepEqual(result, { data: { items: ['live'] }, source: 'gemini' });
	assert.match(request!.url, /\/models\/test-model:generateContent$/);
	assert.equal((request!.init!.headers as Record<string, string>)['x-goog-api-key'], 'test-key');
	const body = JSON.parse(String(request!.init!.body));
	assert.deepEqual(body.generationConfig.responseSchema, schema);
	assert.deepEqual(body.contents[0].parts, opts.parts);
});

for (const [name, fetchImpl] of [
	['HTTP error', async () => geminiReply('{}', 503)],
	['network error', async () => Promise.reject(new TypeError('fetch failed'))],
	['invalid JSON', async () => geminiReply('not json')],
	['empty response', async () => new Response('{}')],
] as const) {
	test(`falls back on ${name}`, async () => {
		const result = await generateJson(opts, config(fetchImpl as typeof fetch));
		assert.deepEqual(result.data, fallback);
		assert.equal(result.source, 'fallback');
	});
}

test('falls back on timeout', async () => {
	const hang: typeof fetch = (_url, init) =>
		new Promise((_resolve, reject) => init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason)));
	const result = await generateJson({ ...opts, timeoutMs: 20 }, config(hang));
	assert.equal(result.source, 'fallback');
	assert.equal(result.reason, 'timeout');
});

test('falls back when the output fails validation', async () => {
	const isItems = (v: unknown): v is typeof fallback => Array.isArray((v as typeof fallback)?.items);
	const result = await generateJson({ ...opts, validate: isItems }, config(async () => geminiReply('{"wrong":1}')));
	assert.equal(result.source, 'fallback');
	assert.equal(result.reason, 'schema mismatch');
});

test('identical requests hit Gemini once', async () => {
	let calls = 0;
	const fetchImpl: typeof fetch = async () => (calls++, geminiReply('{"items":["live"]}'));
	const first = await generateJson(opts, config(fetchImpl));
	const second = await generateJson(opts, config(fetchImpl));
	assert.equal(first.source, 'gemini');
	assert.equal(second.source, 'memo');
	assert.equal(calls, 1);
});
