import assert from 'node:assert/strict';
import { test } from 'node:test';
import { neutralizeMarkdownLinks } from '../../src/lib/okf-links.ts';

test('neutralizes unsupported generated link destinations and keeps their labels', () => {
	assert.equal(neutralizeMarkdownLinks([
		'[위험](javascript:alert(1))',
		'[혼합](<JaVaScRiPt:alert(2)>)',
		'[엔티티](javascript&colon;alert(3))',
		'[숫자형](javascript&#58;alert(4))',
		'![파일](file:///etc/example)',
		'[원격](//example.com/)',
		'[스크립트]: data:text/html;base64,aaa',
		'<mailto:student@example.com>',
	].join('\n')), '위험\n혼합\n엔티티\n숫자형\n파일\n원격\n스크립트\nmailto:student@example.com');
});

test('preserves web URLs, relative paths, and fragments', () => {
	const markdown = [
		'[문서](https://example.com/a(b) "문서")',
		'[자료](http://example.com/a?q=1&sort=up)',
		'[개념](/course/concepts/pcb.md)',
		'[부모](../week02.md)',
		'[근거](#slide-3)',
		'[지원]: <https://example.com/help>',
	].join('\n');
	assert.equal(neutralizeMarkdownLinks(markdown), markdown);
});
