import assert from 'node:assert/strict';
import { test } from 'node:test';

import { renderMarkdown, summarizeBody } from '../../src/lib/wiki-markdown.ts';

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

test('the description after an edit is the first plain paragraph of the body (#36)', () => {
	const body = '# 정의\n\n**PCB**는 [문맥 교환](/course/concepts/context-switch.md) 때 저장된다.[^w1-t32]\n\n- 목록\n\n[^w1-t32]: 1주차 강의 00:32';
	assert.equal(summarizeBody(body), 'PCB는 문맥 교환 때 저장된다.');
	assert.equal(summarizeBody('# 제목만\n- 목록만\n| 표 |'), undefined);
	assert.equal(summarizeBody('```\n코드 안의 문장\n```\n다음 문장'), '다음 문장');
	const long = summarizeBody('가'.repeat(300))!;
	assert.equal(long.length, 160);
	assert.ok(long.endsWith('…'));
});
