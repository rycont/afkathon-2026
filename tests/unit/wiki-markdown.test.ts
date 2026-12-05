import assert from 'node:assert/strict';
import { test } from 'node:test';

import { renderMarkdown } from '../../src/lib/wiki-markdown.ts';

test('a divider-only table line renders without throwing (#35)', () => {
	const { html } = renderMarkdown('정의 문단\n| --- | --- |\n다음 문단', 'os');
	assert.equal(html, '<p>정의 문단</p>\n<p>다음 문단</p>');
});

test('tables with a header, uneven rows, or only a header still render', () => {
	const { html } = renderMarkdown('| 상태 | 설명 |\n| --- | --- |\n| 준비 | CPU 대기 | 추가 |', 'os');
	assert.match(html, /<th>상태<\/th><th>설명<\/th>/);
	assert.match(html, /<td>준비<\/td><td>CPU 대기<\/td><td>추가<\/td>/);
	assert.match(renderMarkdown('| 상태 |', 'os').html, /<th>상태<\/th><\/tr><\/thead><tbody><\/tbody>/);
});
