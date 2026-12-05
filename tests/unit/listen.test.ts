import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chunkRange, removeOverlap } from '../../src/lib/listen.ts';
import { sampleLecture } from '../../src/lib/listen-sample.ts';

test('removes a repeated sentence at the chunk boundary', () => {
	assert.equal(
		removeOverlap('프로세스의 상태를 저장합니다. 이것이 PCB입니다.', '이것이 PCB입니다! 다음은 스레드입니다.'),
		'다음은 스레드입니다.',
	);
});

test('preserves repeated sentences outside the overlap', () => {
	assert.equal(removeOverlap('문맥 교환입니다. 다음으로 넘어갑니다.', '문맥 교환입니다.'), '문맥 교환입니다.');
});

test('removes the longest phrase repeated across a split sentence', () => {
	assert.equal(
		removeOverlap('커널은 먼저 프로세스의 현재 상태를', '프로세스의 현재 상태를 저장한 뒤, 다음 프로세스를 실행합니다.'),
		'저장한 뒤, 다음 프로세스를 실행합니다.',
	);
	assert.equal(removeOverlap('Save the process state', 'stateful applications still run'), 'stateful applications still run');
});

test('handles an empty or completely duplicated chunk', () => {
	assert.equal(removeOverlap('앞 문장입니다.', ''), '');
	assert.equal(removeOverlap('앞 문장입니다.', '앞 문장입니다.'), '');
});

test('formats overlap and fractional end times', () => {
	assert.equal(chunkRange(28, 58), '00:28–00:58');
	assert.equal(chunkRange(56, 83.551), '00:56–01:23');
});

test('preserves fixture ordering and alignment for each lecture', () => {
	for (const week of [1, 2]) {
		const lecture = sampleLecture(week)!;
		assert.deepEqual(lecture.chunks.map(({ index }) => index), [0, 1, 2]);
		assert.deepEqual(lecture.chunks.map(({ start }) => start), [0, 28, 56]);
		for (const chunk of lecture.chunks) {
			assert.ok(lecture.slides.find(({ n }) => n === chunk.slide));
		}
	}
	const { chunks } = sampleLecture(1)!;
	assert.match(chunks[1].text, /^운영체제는 프로세스마다/);
});
