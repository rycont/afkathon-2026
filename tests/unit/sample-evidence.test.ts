import assert from 'node:assert/strict';
import { test } from 'node:test';

import { appEvidenceHref } from '../../src/lib/sample-evidence.ts';

test('raw sample evidence files map to the same moment in the sample lecture page (#47)', () => {
	assert.equal(appEvidenceHref('/sample/week01/lecture.mp3#t=6'), '/lecture/1?sample=1#chunk-0');
	assert.equal(appEvidenceHref('/sample/week01/lecture.mp3#t=44'), '/lecture/1?sample=1#chunk-1');
	// Past the last chunk start (3 chunks, 28 s apart): clamp to the last chunk that exists.
	assert.equal(appEvidenceHref('/sample/week02/lecture.mp3#t=90'), '/lecture/2?sample=1#chunk-2');
	assert.equal(appEvidenceHref('/sample/week02/slide-03.svg'), '/lecture/2?sample=1#slide-3');
	assert.equal(appEvidenceHref('/sample/week01/lecture.mp3'), '/lecture/1?sample=1');
	assert.equal(appEvidenceHref('/sample/week01/transcript.md'), '/lecture/1?sample=1');
});

test('in-app and unknown resources are left alone', () => {
	for (const href of ['/lecture/2#slide-4', 'https://example.com/a.svg', '/sample/week09/slide-01.svg', '/sample/week01/other.mp3']) {
		assert.equal(appEvidenceHref(href), href);
	}
});
