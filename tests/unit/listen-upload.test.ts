import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pcmWavDuration, readUploadForm, UploadTooLargeError } from '../../src/lib/listen-upload.ts';

test('enforces the byte cap on an upload without Content-Length', async () => {
	let cancelled = false;
	const body = new ReadableStream<Uint8Array>({
		pull(controller) { controller.enqueue(new Uint8Array(6)); },
		cancel() { cancelled = true; },
	});
	const init = { method: 'POST', body, duplex: 'half' as const };
	const request = new Request('http://localhost/upload', init);
	assert.equal(request.headers.get('content-length'), null);
	await assert.rejects(readUploadForm(request, 10), UploadTooLargeError);
	assert.equal(cancelled, true);
});

test('parses a multipart upload within the cap', async () => {
	const form = new FormData();
	form.set('chunk_index', '3');
	const request = new Request('http://localhost/upload', { method: 'POST', body: form });
	assert.equal((await readUploadForm(request, 512)).get('chunk_index'), '3');
});

test('validates PCM headers and determines duration from the data bytes', () => {
	const wave = Buffer.alloc(44 + 960_000);
	wave.write('RIFF', 0);
	wave.writeUInt32LE(wave.length - 8, 4);
	wave.write('WAVEfmt ', 8);
	wave.writeUInt32LE(16, 16);
	wave.writeUInt16LE(1, 20);
	wave.writeUInt16LE(1, 22);
	wave.writeUInt32LE(16_000, 24);
	wave.writeUInt32LE(32_000, 28);
	wave.writeUInt16LE(2, 32);
	wave.writeUInt16LE(16, 34);
	wave.write('data', 36);
	wave.writeUInt32LE(960_000, 40);
	assert.equal(pcmWavDuration(Uint8Array.from(wave).buffer), 30);
	wave.writeUInt32LE(1, 28);
	assert.equal(pcmWavDuration(Uint8Array.from(wave).buffer), undefined);
	wave.writeUInt32LE(32_000, 28);
	wave.writeUInt16LE(3, 20);
	assert.equal(pcmWavDuration(Uint8Array.from(wave).buffer), undefined);
});
