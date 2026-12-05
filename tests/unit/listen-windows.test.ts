import assert from 'node:assert/strict';
import { test } from 'node:test';
import { audioWindows, type AudioWindow } from '../../src/lib/listen-windows.ts';

test('makes sample-accurate overlapping windows across uneven input batches', () => {
	const chunks: AudioWindow[] = [];
	const window = audioWindows(2, (chunk) => chunks.push(chunk));
	const samples = Float32Array.from({ length: 125 }, (_, i) => i);
	window.push(samples.subarray(0, 37));
	window.push(samples.subarray(37, 61));
	window.push(samples.subarray(61));
	window.finish();
	assert.deepEqual(chunks.map(({ index, end }) => [index, end]), [[0, 30], [1, 58], [2, 62.5]]);
	assert.deepEqual(chunks[0].samples, samples.slice(0, 60));
	assert.deepEqual(chunks[1].samples, samples.slice(56, 116));
	assert.deepEqual(chunks[2].samples, samples.slice(112));
});

test('does not emit a final window containing only previously emitted samples', () => {
	const chunks: AudioWindow[] = [];
	const window = audioWindows(2, (chunk) => chunks.push(chunk));
	window.push(new Float32Array(60));
	window.finish();
	assert.deepEqual(chunks.map(({ end }) => end), [30]);
});
