import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chunkIndexAt } from '../../src/lib/chunk-link.ts';

test('maps timestamps to chunks by the 28-second step', () => {
	assert.equal(chunkIndexAt('00:03', 2), 0);
	assert.equal(chunkIndexAt('00:28', 2), 1);
	assert.equal(chunkIndexAt('01:03', 2), 2);
});

test('clamps timestamps past the last chunk to the last chunk', () => {
	assert.equal(chunkIndexAt('01:30', 2), 2);
	assert.equal(chunkIndexAt('59:59', 2), 2);
});

test('falls back to the first chunk for malformed timestamps', () => {
	assert.equal(chunkIndexAt('', 2), 0);
	assert.equal(chunkIndexAt('ab:cd', 2), 0);
});
