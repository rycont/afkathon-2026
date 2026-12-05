import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isOkfDocumentPath, mergeOkf, mergeOkfChange, overlayOkfFiles, parseOkf, removedBlockKeys, serializeOkf } from '../../src/lib/okf.ts';

const contextSwitch = 'course/concepts/context-switch.md';

function bundle(name: string, path: string) {
	const content = readFileSync(new URL(`../../src/data/sample/wiki/${name}/${path}`, import.meta.url), 'utf8');
	return parseOkf({ path, content });
}

function snapshot(week: number, path: string) {
	return bundle(`after-week0${week}`, path);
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

test('classifies a merge as created, refined, or unchanged', () => {
	const week1 = snapshot(1, contextSwitch);
	assert.equal(mergeOkfChange(undefined, week1).action, 'created');
	assert.equal(mergeOkfChange(week1, week1).action, 'unchanged');
	const { merged, action } = mergeOkfChange(week1, snapshot(2, contextSwitch));
	assert.equal(action, 'refined');
	assert.deepEqual(merged, mergeOkf(week1, snapshot(2, contextSwitch)));
});

test('the fixed sample baselines turn each finish into new and refined wiki entries', () => {
	const week1Paths = [
		'course/concepts/process.md', 'course/concepts/process-state.md', 'course/concepts/pcb.md',
		'course/concepts/context-switch.md', 'course/concepts/thread.md', 'course/concepts/multithreading.md',
		'course/lectures/week01.md',
	];
	const beforeWeek1 = new Map(['course/concepts/process.md', 'course/concepts/process-state.md']
		.map((path) => [path, bundle('before-week01', path)]));
	const week1Actions = week1Paths.map((path) => mergeOkfChange(beforeWeek1.get(path), snapshot(1, path)).action);
	assert.deepEqual(week1Actions, ['refined', 'refined', 'created', 'created', 'created', 'created', 'created']);

	// Week 2 merges into the after-week01 wiki: recurring concepts are refined, new ones created.
	assert.equal(mergeOkfChange(snapshot(1, contextSwitch), snapshot(2, contextSwitch)).action, 'refined');
	assert.equal(mergeOkfChange(undefined, snapshot(2, 'course/concepts/round-robin.md')).action, 'created');
});

test('a block the user deleted or rewrote in the editor is not merged back in (#36)', () => {
	const pcb = 'course/concepts/pcb.md';
	const original = snapshot(1, pcb);
	// The user drops the "저장하는 정보" section and rewrites the definition.
	const edited = original.body
		.replace(/# 저장하는 정보[\s\S]*?(?=# 관련 개념)/, '')
		.replace('운영체제는 프로세스마다 프로세스 제어 블록(PCB)을 하나씩 둔다.[^w1-t32]', 'PCB는 커널 메모리에 있다.');
	const saved = {
		...original,
		frontmatter: { ...original.frontmatter, dismissed: removedBlockKeys(original.body, edited) },
		body: edited,
	};
	assert.equal((saved.frontmatter.dismissed as string[]).length, 2);

	// A finish that resends the original text (e.g. the cached fixture) keeps the edit as is.
	const { merged, action } = mergeOkfChange(saved, { ...original, frontmatter: { ...original.frontmatter, weeks: [1] } });
	assert.equal(action, 'unchanged');
	assert.equal(merged.body, edited);
	assert.doesNotMatch(merged.body, /저장하는 정보/);

	// Genuinely new content is still appended.
	const later = mergeOkf(saved, { ...original, body: '## 2주차에 다시 등장\n\n스케줄러가 PCB를 큐에 넣는다.' });
	assert.match(later.body, /2주차에 다시 등장/);
	assert.doesNotMatch(later.body, /저장하는 정보/);
});

test('the OKF export keeps bundled entries when only some documents are stored (#37)', () => {
	const sample = ['course/concepts/index.md', 'course/concepts/pcb.md', 'course/concepts/thread.md', 'course/lectures/week01.md']
		.map((path) => ({ path, content: `bundled ${path}` }));
	const edited = { path: 'course/concepts/pcb.md', content: 'edited pcb' };
	assert.deepEqual(overlayOkfFiles(sample, [edited]), [
		edited,
		{ path: 'course/concepts/thread.md', content: 'bundled course/concepts/thread.md' },
		{ path: 'course/lectures/week01.md', content: 'bundled course/lectures/week01.md' },
	]);
});
