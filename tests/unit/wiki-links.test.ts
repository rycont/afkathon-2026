import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isSafeHref } from '../../src/lib/safe-href.ts';

test('allows http(s), site-relative, relative and in-page links', () => {
	for (const href of ['https://example.com', 'http://example.com/a', '/courses/os/wiki/concepts/pcb', 'concepts/pcb', '#src-1']) {
		assert.equal(isSafeHref(href), true, href);
	}
});

test('rejects script and other schemes, including obfuscated ones', () => {
	for (const href of ['javascript:alert(1)', 'JavaScript:alert(1)', 'java\tscript:alert(1)', ' javascript:x', 'data:text/html,x', 'vbscript:x', '//evil.example']) {
		assert.equal(isSafeHref(href), false, href);
	}
});
