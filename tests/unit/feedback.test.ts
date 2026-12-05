import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feedbackOptions, linkFeedback } from '../../src/lib/feedback.ts';
import { nextAutomaticFeedbackAt } from '../../src/lib/feedback-timing.ts';
import { generateJson } from '../../src/lib/gemini.ts';

test('automatic feedback is due 90 seconds after editing or the previous request, whichever is later', () => {
	const firstEdit = 1500;
	assert.equal(nextAutomaticFeedbackAt(firstEdit, -Infinity), 91_500);

	const manualSave = 25_000;
	const nextEdit = 26_000;
	assert.equal(nextAutomaticFeedbackAt(nextEdit, manualSave), 116_000);
	assert.equal(nextAutomaticFeedbackAt(nextEdit, 116_000), 206_000);
	assert.equal(nextAutomaticFeedbackAt(90_000, 100_000), 190_000);
});

test('Gemini failure returns the three cached feedback kinds with linked slide and transcript evidence', async () => {
	let calls = 0;
	const options = feedbackOptions(1, '스레드는 각자 코드와 힙을 가짐', true);
	assert.equal(options.timeoutMs, 6000);
	const result = await generateJson(options, {
		apiKey: 'unit-test',
		model: 'unit-test',
		fetch: async () => {
			calls++;
			return new Response(null, { status: 503 });
		},
	});
	assert.equal(calls, 1);
	assert.equal(result.source, 'fallback');

	const items = linkFeedback(result.data.items, 1, true);
	assert.deepEqual(new Set(items.map((item) => item.type)), new Set(['missed', 'misconception', 'connection']));
	for (const item of items) {
		assert.ok(item.evidence.some((evidence) => evidence.slide > 0 &&
			evidence.chunkIndex !== undefined && evidence.t && evidence.quote));
	}
	assert.deepEqual(items[0].evidence[1], {
		slide: 5,
		t: '00:54',
		chunkIndex: 1,
		quote: '문맥 교환은 순수한 오버헤드입니다',
	});
});

test('sample week 2 falls back without a key and resolves evidence against the right week', async () => {
	const result = await generateJson(feedbackOptions(2, '디스패처가 CPU를 넘겨줌', true), {
		model: 'unit-test',
		fetch: async () => assert.fail('A Gemini request requires a key'),
	});
	assert.equal(result.source, 'fallback');

	const items = linkFeedback(result.data.items, 2, true);
	const connection = items.find(({ type }) => type === 'connection');
	assert.equal(connection?.evidence[0].t, '00:28');
	assert.equal(connection?.evidence[1].week, 1);
	assert.equal(connection?.evidence[1].chunkIndex, 1);
	assert.equal(items.find(({ type }) => type === 'misconception')?.evidence[1].slide, 6);
});

test('sample mode sends the typed note and uses a successful Gemini response', async () => {
	const note = '문맥 교환 시 CPU가 유용한 일을 하나요?';
	const result = await generateJson(feedbackOptions(1, note, true), {
		apiKey: 'unit-test',
		model: 'unit-test',
		fetch: async (_url, init) => {
			assert.match(String(init?.body), new RegExp(note.slice(0, -1)));
			return Response.json({ candidates: [{ content: { parts: [{ text: '{"items":[]}' }] } }] });
		},
	});
	assert.equal(result.source, 'gemini');
	assert.deepEqual(result.data, { items: [] });
});

test('live feedback rejects unsupported kinds, wrong timestamps and fabricated quotes', () => {
	const options = feedbackOptions(1, '문맥 교환: PCB에 저장하고 복원', false);
	const item = {
		type: 'missed',
		title: '문맥 교환 비용',
		message: '문맥 교환이 잦으면 오버헤드가 커집니다.',
		evidence: [{ slide: 5, t: '00:54', quote: '문맥 교환은 순수한 오버헤드입니다' }],
	};
	assert.equal(options.validate?.({ items: [item] }), true);
	assert.equal(options.validate?.({ items: [{ ...item, type: 'summary' }] }), false);
	assert.equal(options.validate?.({ items: [{ ...item, evidence: [{ ...item.evidence[0], t: '00:59' }] }] }), false);
	assert.equal(options.validate?.({ items: [{ ...item, evidence: [{ ...item.evidence[0], quote: '실행 속도가 빨라집니다' }] }] }), false);
});
