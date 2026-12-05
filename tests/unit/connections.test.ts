import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
	earlierConcepts,
	loadWeekConnections,
	safeWeekConnections,
	resolveConnections,
	validateConnections,
	type ConceptRef,
	type ConnectionConcept,
	type ConnectionsPayload,
	type LectureMaterial,
} from '../../src/lib/connections.ts';
import type { GenerateOptions, GenerateResult } from '../../src/lib/gemini.ts';

const concepts: ConnectionConcept[] = [
	{ path: 'course/concepts/process-state.md', slug: 'concepts/process-state', title: '프로세스 상태', weeks: [1] },
	{ path: 'course/concepts/context-switch.md', slug: 'concepts/context-switch', title: '문맥 교환', weeks: [1] },
	{ path: 'course/concepts/pcb.md', slug: 'concepts/pcb', title: '프로세스 제어 블록(PCB)', weeks: [1] },
	{ path: 'course/concepts/cpu-scheduler.md', slug: 'concepts/cpu-scheduler', title: 'CPU 스케줄러', weeks: [2] },
	{ path: 'course/concepts/thread.md', slug: 'concepts/thread', title: '스레드', weeks: [1, 2] },
];

const material: LectureMaterial = {
	week: 2,
	title: 'CPU 스케줄링',
	slides: [{ n: 1, title: '표지', bullets: [] }, { n: 2, title: 'CPU 스케줄러', bullets: ['준비 큐'] }],
	script: [{ slide: 2, sentences: ['준비 큐에서 하나를 고릅니다.'] }],
};

const ref = (week: number, concept: string, conceptPath: string): ConceptRef => ({ week, concept, path: conceptPath });

const payload: ConnectionsPayload = {
	week: 2,
	summary: '2주차는 1주차 개념 위에서 동작합니다.',
	connections: [
		{
			id: 'ready-queue-process-state',
			from: ref(2, 'CPU 스케줄러', 'course/concepts/cpu-scheduler.md'),
			to: ref(1, '프로세스 상태', 'course/concepts/process-state.md'),
			message: '스케줄러가 고르는 대상은 준비 상태 프로세스입니다.',
			evidence: [
				{ week: 2, slide: 2, t: '00:12', quote: '준비 큐에 있는 프로세스 중 하나를 고릅니다' },
				{ week: 1, slide: 3, quote: '프로세스는 다섯 가지 상태를 오갑니다' },
			],
		},
	],
};

test('earlierConcepts keeps concepts the wiki already knew, including ones a merge extended', () => {
	assert.deepEqual(earlierConcepts(concepts, 2).map((c) => c.path), [
		'course/concepts/context-switch.md',
		'course/concepts/pcb.md',
		'course/concepts/process-state.md',
		'course/concepts/thread.md',
	]);
});

test('resolveConnections links the earlier-week concept to its wiki entry and labels evidence', () => {
	const [connection] = resolveConnections(payload, { courseId: 'os', week: 2, concepts });
	assert.ok(connection);
	assert.equal(connection.to.href, '/courses/os/wiki/concepts/process-state');
	assert.equal(connection.to.concept, '프로세스 상태');
	assert.equal(connection.to.week, 1);
	assert.equal(connection.from.href, '/courses/os/wiki/concepts/cpu-scheduler');

	const [unlinked] = resolveConnections(
		{ ...payload, connections: [{ ...payload.connections[0], from: ref(2, 'CPU 스케줄러', 'course/concepts/nope.md') }] },
		{ courseId: 'os', week: 2, concepts },
	);
	assert.ok(unlinked);
	assert.equal(unlinked.from.href, null);
	assert.deepEqual(connection.evidence.map((e) => e.label), [
		'2주차 슬라이드 2 · 00:12',
		'1주차 슬라이드 3',
	]);
	assert.equal(connection.slide, 2);
});

test('resolveConnections drops connections without this-week evidence or an earlier-week concept', () => {
	const resolved = resolveConnections(
		{
			week: 2,
			summary: 'x',
			connections: [
				{ ...payload.connections[0], id: 'unknown-concept', to: ref(1, '없는 개념', 'course/concepts/nope.md') },
				{
					...payload.connections[0],
					id: 'no-this-week-evidence',
					evidence: [{ week: 1, slide: 3, quote: '1주차만' }],
				},
				{ ...payload.connections[0], id: 'same-week-concept', to: ref(2, 'CPU 스케줄러', 'course/concepts/cpu-scheduler.md') },
			],
		},
		{ courseId: 'os', week: 2, concepts },
	);
	assert.deepEqual(resolved, []);
});

test('validateConnections accepts the cached shape', () => {
	const allowedPaths = new Set(['course/concepts/process-state.md']);
	assert.equal(validateConnections(payload, { week: 2, allowedPaths, maxSlide: 7 }), true);
});

for (const [name, mutate] of [
	['an unknown earlier concept', (p: ConnectionsPayload) => (p.connections[0].to.path = 'course/concepts/nope.md')],
	['a same-week target', (p: ConnectionsPayload) => (p.connections[0].to.week = 2)],
	['a later-week target', (p: ConnectionsPayload) => (p.connections[0].to.week = 3)],
	['a mismatched from.week', (p: ConnectionsPayload) => (p.connections[0].from.week = 1)],
	['no evidence from this week', (p: ConnectionsPayload) => (p.connections[0].evidence = [{ week: 1, slide: 3, quote: '1주차만' }])],
	['a slide past the deck', (p: ConnectionsPayload) => (p.connections[0].evidence = [{ week: 2, slide: 9, quote: 'x' }])],
	['an empty summary', (p: ConnectionsPayload) => (p.summary = ' ')],
	['no connections', (p: ConnectionsPayload) => (p.connections = [])],
] as const) {
	test(`validateConnections rejects ${name}`, () => {
		const candidate = structuredClone(payload);
		mutate(candidate);
		assert.equal(
			validateConnections(candidate, {
				week: 2,
				allowedPaths: new Set(['course/concepts/process-state.md']),
				maxSlide: 7,
			}),
			false,
		);
	});
}

test('loadWeekConnections asks Gemini for the cache on the sample path and resolves the result', async () => {
	let seen: { preferCache?: boolean; fallback?: unknown; task?: string } = {};
	const result = await loadWeekConnections({
		courseId: 'os',
		week: 2,
		sample: true,
		concepts,
		material,
		cached: payload,
		generate: async <T>(opts: GenerateOptions<T>): Promise<GenerateResult<T>> => {
			seen = { preferCache: opts.preferCache, fallback: opts.fallback, task: opts.task };
			return { data: opts.fallback as T, source: 'fallback' };
		},
	});

	assert.equal(seen.task, 'week-connections');
	assert.equal(seen.preferCache, true);
	assert.equal(seen.fallback, payload);
	assert.equal(result.source, 'fallback');
	assert.equal(result.summary, payload.summary);
	assert.equal(result.connections.length, 1);
});

test('loadWeekConnections shows nothing when the week has no material or no earlier concepts', async () => {
	const generate = async () => {
		throw new Error('Gemini must not be called');
	};
	const noMaterial = await loadWeekConnections({
		courseId: 'os',
		week: 2,
		sample: false,
		concepts,
		material: null,
		cached: payload,
		generate,
	});
	const noPriorConcepts = await loadWeekConnections({
		courseId: 'os',
		week: 2,
		sample: false,
		concepts: concepts.filter((c) => c.weeks.every((w) => w >= 2)),
		material,
		cached: payload,
		generate,
	});
	assert.deepEqual(noMaterial.connections, []);
	assert.deepEqual(noPriorConcepts.connections, []);
});

test('the sample cache links only to concept files that exist in the week-1 wiki bundle', () => {
	const root = path.resolve('src/data/sample');
	const cache = JSON.parse(
		readFileSync(path.join(root, 'week02.connections.json'), 'utf8'),
	) as ConnectionsPayload;
	const week1Files = readdirSync(path.join(root, 'wiki/after-week01/course/concepts'));
	assert.ok(cache.connections.length > 0);

	for (const connection of cache.connections) {
		const file = connection.to.path.replace(/^course\/concepts\//, '');
		assert.ok(
			week1Files.includes(file),
			`${connection.id}: ${connection.to.path} is missing from the week-1 wiki bundle`,
		);
		assert.ok(
			connection.evidence.some((evidence) => evidence.week === 2 && evidence.slide > 0),
			`${connection.id}: needs a week-2 slide as evidence`,
		);
	}
});

test('safeWeekConnections falls back on a D1 failure and hides the section without a fallback (#38)', async () => {
	const cachedView = { source: 'fallback' as const, summary: '연결', connections: [] };
	const failing = async () => { throw new Error('D1_ERROR: database unavailable'); };
	assert.equal(await safeWeekConnections(failing, async () => cachedView), cachedView);
	assert.equal(await safeWeekConnections(failing, null), null);
	assert.equal(await safeWeekConnections(failing, failing), null);
	assert.equal(await safeWeekConnections(async () => cachedView, null), cachedView);
});
