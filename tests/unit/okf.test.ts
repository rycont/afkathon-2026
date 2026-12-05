import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isOkfDocumentPath, mergeOkf, parseOkf, serializeOkf } from '../../src/lib/okf.ts';

const contextSwitch = 'course/concepts/context-switch.md';

function snapshot(week: number, path: string) {
	const content = readFileSync(new URL(`../../src/data/sample/wiki/after-week0${week}/${path}`, import.meta.url), 'utf8');
	return parseOkf({ path, content });
}

test('round-trips OKF frontmatter and uses the bundle-relative file path as the ID', () => {
	const document = snapshot(1, contextSwitch);
	assert.equal(document.frontmatter.type, 'Concept');
	assert.deepEqual(document.frontmatter.weeks, [1]);
	assert.deepEqual(document.frontmatter.tags, ['운영체제', '1주차', '시험 강조']);
	assert.deepEqual(document.frontmatter.generated, {
		by: 'ai_study_partner/gemini',
		at: '2026-09-01T11:00:00+09:00',
	});
	assert.deepEqual((document.frontmatter.sources as unknown[])[0], {
		id: 'w1-slide5',
		resource: '/sample/week01/slide-05.svg',
		title: '1주차 슬라이드 5 · 문맥 교환',
	});
	assert.equal(serializeOkf(document).path, contextSwitch);
	assert.deepEqual(parseOkf(serializeOkf(document)), document);
	assert.equal(snapshot(1, 'course/lectures/week01.md').frontmatter.type, 'Lecture');
	assert.equal(isOkfDocumentPath('course/concepts/index.md'), false);
	assert.equal(isOkfDocumentPath('course/concepts/../../outside.md'), false);
});

test('finishing the same lecture twice appends only once and preserves existing notes', () => {
	const week1 = snapshot(1, contextSwitch);
	const corrected = {
		...week1,
		frontmatter: { ...week1.frontmatter, custom: '수업 중 직접 확인' },
		body: week1.body + '\n직접 추가한 보충 설명\n',
	};
	const week2 = snapshot(2, contextSwitch);
	const finished = mergeOkf(corrected, week2);
	assert.ok(finished.body.startsWith(corrected.body));
	assert.match(finished.body, /디스패처가 문맥 교환을 수행한다/);
	assert.match(finished.body, /\/course\/concepts\/round-robin\.md/);
	assert.deepEqual(finished.frontmatter.weeks, [1, 2]);
	assert.equal(finished.frontmatter.custom, '수업 중 직접 확인');
	assert.equal((finished.frontmatter.sources as unknown[]).length, 6);

	const retried = mergeOkf(finished, week2);
	assert.deepEqual(retried, finished);
	assert.equal(retried.body.match(/디스패처가 문맥 교환을 수행한다/g)?.length, 1);
	assert.deepEqual(mergeOkf(week1, week1), week1);
});

test('appends a complete definition block even when its heading and some prose already exist', () => {
	const document = snapshot(1, contextSwitch);
	const existing = {
		...document,
		body: '# 정의\n\n첫 번째 정의입니다.\n\n# 예시\n\n같은 문장을 다른 맥락에서 사용합니다.\n',
	};
	const incoming = {
		...document,
		body: '# 정의\n\n더 정확한 정의입니다.\n같은 문장을 다른 맥락에서 사용합니다.\n',
	};

	const merged = mergeOkf(existing, incoming);
	assert.ok(merged.body.startsWith(existing.body));
	assert.match(merged.body, /# 정의\n\n더 정확한 정의입니다\.\n같은 문장을 다른 맥락에서 사용합니다\.$/m);
	assert.deepEqual(mergeOkf(merged, incoming), merged);
});
