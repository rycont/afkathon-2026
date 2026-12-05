// #18 누적: 이번 주차 슬라이드·전사를 이미 정리된 위키 개념과 비교해 연결 목록을 만든다.
// 예시 데이터 경로(sample=1)는 캐시(src/data/sample/week02.connections.json)를 그대로 쓰고,
// Gemini가 느리거나 실패하면 같은 캐시로 되돌아간다(src/lib/gemini.ts).
import type { GenerateOptions, GenerateResult, Part, ResultSource } from './gemini';

/** Evidence attached to a connection: slide number + transcript timestamp + quoted words. */
export type ConnectionEvidence = { week?: number; slide: number; t?: string; quote?: string };

export type ConceptRef = { week: number; concept: string; path: string };

export type WeekConnection = {
	id: string;
	from: ConceptRef;
	to: ConceptRef;
	message: string;
	evidence: ConnectionEvidence[];
};

export type ConnectionsPayload = {
	week: number;
	step?: string;
	summary: string;
	connections: WeekConnection[];
};

/** The wiki side of a connection: only what the prompt and the links need. */
export type ConnectionConcept = {
	path: string;
	slug: string;
	title: string;
	weeks: number[];
	description?: string;
	body?: string;
};

export type ResolvedEvidence = ConnectionEvidence & { label: string };

export type ResolvedConnection = {
	id: string;
	message: string;
	from: { week: number; concept: string; href: string | null };
	to: { week: number; concept: string; href: string };
	evidence: ResolvedEvidence[];
	/** Slide of this lecture the connection comes from; connections are listed in lecture order. */
	slide: number;
};

export type WeekAccumulation = {
	source: ResultSource;
	summary: string;
	connections: ResolvedConnection[];
};

export type LectureMaterial = {
	week: number;
	title: string;
	slides: { n: number; title: string; bullets: string[] }[];
	script: { slide: number; sentences: string[] }[];
};

/**
 * The "already in the wiki" side of a connection: concepts the wiki knew before this week,
 * including ones a later merge kept extending (`weeks: [1, 2]`).
 */
export function earlierConcepts(concepts: ConnectionConcept[], week: number): ConnectionConcept[] {
	return concepts
		.filter((c) => c.path.startsWith('course/concepts/') && c.weeks.some((w) => w < week))
		.sort((a, b) => a.path.localeCompare(b.path));
}

export function buildConnectionParts(prior: ConnectionConcept[], material: LectureMaterial): Part[] {
	const conceptList = prior.map((c) => ({
		path: c.path,
		title: c.title,
		description: c.description ?? '',
		summary: (c.body ?? '').replace(/\s+/g, ' ').slice(0, 300),
	}));
	return [
		{
			text: [
				`${material.week}주차 "${material.title}" 수업 내용과 이미 정리된 이전 주차 위키 개념을 비교해 연결 목록을 만드세요.`,
				'이전 주차 개념 중 이번 주차 내용과 직접 이어지는 것만 3~5개 고르고, to.path 에는 주어진 개념 경로를 그대로 쓰세요.',
				'각 연결에는 이번 주차 슬라이드 번호·인용과 이전 주차 슬라이드 번호·인용을 근거로 넣으세요. 인용은 자료에 있는 문장만 쓰세요.',
				`자료: ${JSON.stringify({ priorConcepts: conceptList, slides: material.slides, transcript: material.script })}`,
			].join('\n'),
		},
	];
}

export function connectionsSchema(week: number) {
	const ref = (description: string) => ({
		type: 'OBJECT',
		properties: {
			week: { type: 'INTEGER', description },
			concept: { type: 'STRING' },
			path: { type: 'STRING', description: 'course/concepts/<slug>.md' },
		},
		required: ['week', 'concept', 'path'],
	});
	return {
		type: 'OBJECT',
		properties: {
			summary: { type: 'STRING', description: '이번 주차와 이전 주차가 어떻게 이어지는지 한두 문장' },
			connections: {
				type: 'ARRAY',
				items: {
					type: 'OBJECT',
					properties: {
						id: { type: 'STRING' },
						message: { type: 'STRING' },
						from: ref(`이번 주차(${week}) 개념`),
						to: ref(`${week}주차보다 이전 개념`),
						evidence: {
							type: 'ARRAY',
							items: {
								type: 'OBJECT',
								properties: {
									week: { type: 'INTEGER' },
									slide: { type: 'INTEGER' },
									t: { type: 'STRING', description: 'mm:ss' },
									quote: { type: 'STRING' },
								},
								required: ['week', 'slide', 'quote'],
							},
						},
					},
					required: ['id', 'message', 'from', 'to', 'evidence'],
				},
			},
		},
		required: ['summary', 'connections'],
	};
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

function isEvidence(value: unknown): value is ConnectionEvidence {
	if (!value || typeof value !== 'object') return false;
	const ev = value as Record<string, unknown>;
	return Number.isInteger(ev.slide) && (ev.slide as number) > 0 &&
		(ev.week === undefined || Number.isInteger(ev.week)) &&
		(ev.t === undefined || isText(ev.t)) &&
		(ev.quote === undefined || isText(ev.quote));
}

/** Rejects model output whose JSON parses but does not point at real earlier-week concepts. */
export function validateConnections(
	value: unknown,
	expected: { week: number; allowedPaths: Set<string>; maxSlide: number },
): value is ConnectionsPayload {
	if (!value || typeof value !== 'object') return false;
	const payload = value as Record<string, unknown>;
	if (!isText(payload.summary) || !Array.isArray(payload.connections)) return false;
	if (payload.connections.length === 0 || payload.connections.length > 8) return false;
	return payload.connections.every((raw) => {
		if (!raw || typeof raw !== 'object') return false;
		const c = raw as Record<string, unknown>;
		if (!isText(c.id) || !isText(c.message)) return false;
		const from = c.from as Record<string, unknown> | undefined;
		const to = c.to as Record<string, unknown> | undefined;
		if (!from || !to) return false;
		if (from.week !== expected.week || !isText(from.concept) || !isText(from.path)) return false;
		if (!Number.isInteger(to.week) || (to.week as number) >= expected.week) return false;
		if (!isText(to.concept) || !isText(to.path) || !expected.allowedPaths.has(to.path)) return false;
		if (!Array.isArray(c.evidence) || !c.evidence.every(isEvidence)) return false;
		const evidence = c.evidence as ConnectionEvidence[];
		const thisWeek = evidence.filter((ev) => (ev.week ?? expected.week) === expected.week);
		return thisWeek.length > 0 &&
			thisWeek.every((ev) => ev.slide <= expected.maxSlide);
	});
}

/** Keeps only connections that resolve to an earlier-week wiki entry and carry this-week evidence. */
export function resolveConnections(
	payload: ConnectionsPayload,
	options: { courseId: string; week: number; concepts: ConnectionConcept[] },
): ResolvedConnection[] {
	const { courseId, week, concepts } = options;
	const byPath = new Map(concepts.map((c) => [c.path, c]));
	const wikiHref = (concept: ConnectionConcept) => `/courses/${courseId}/wiki/${concept.slug}`;
	const resolved: ResolvedConnection[] = [];

	for (const connection of payload.connections) {
		const prior = byPath.get(connection.to.path);
		if (!prior || prior.weeks.length === 0 || !prior.weeks.some((w) => w < week)) continue;
		const evidence: ResolvedEvidence[] = connection.evidence
			.filter((ev) => Number.isInteger(ev.slide) && ev.slide > 0)
			.map((ev) => ({
				...ev,
				label: `${ev.week ?? week}주차 슬라이드 ${ev.slide}${ev.t ? ` · ${ev.t}` : ''}`,
			}));
		const thisWeek = evidence.filter((ev) => (ev.week ?? week) === week);
		if (thisWeek.length === 0) continue;
		const anchor = byPath.get(connection.from.path);
		resolved.push({
			id: connection.id,
			message: connection.message,
			from: { week, concept: connection.from.concept, href: anchor ? wikiHref(anchor) : null },
			to: { week: Math.min(...prior.weeks), concept: prior.title, href: wikiHref(prior) },
			evidence,
			slide: Math.min(...thisWeek.map((ev) => ev.slide)),
		});
	}

	// Drop repeated ids and list the rest in lecture order.
	const seen = new Set<string>();
	return resolved
		.sort((a, b) => a.slide - b.slide || a.id.localeCompare(b.id))
		.filter((c) => {
			if (seen.has(c.id)) return false;
			seen.add(c.id);
			return true;
		});
}

/**
 * Builds the accumulation view for a week: `source` says whether Gemini or the cache answered.
 * Returns no connections when there is nothing to compare, so the UI shows nothing.
 */
export async function loadWeekConnections(options: {
	courseId: string;
	week: number;
	sample: boolean;
	concepts: ConnectionConcept[];
	material: LectureMaterial | null;
	cached: ConnectionsPayload | null;
	generate: <T>(opts: GenerateOptions<T>) => Promise<GenerateResult<T>>;
}): Promise<WeekAccumulation> {
	const { courseId, week, concepts, material, cached } = options;
	const prior = earlierConcepts(concepts, week);
	const empty: WeekAccumulation = { source: 'fallback', summary: '', connections: [] };
	if (!material || prior.length === 0) return empty;

	const allowedPaths = new Set(prior.map((c) => c.path));
	const maxSlide = Math.max(...material.slides.map((slide) => slide.n));
	const fallback: ConnectionsPayload = cached?.week === week ? cached : { week, summary: '', connections: [] };

	const result = await options.generate<ConnectionsPayload>({
		task: 'week-connections',
		parts: buildConnectionParts(prior, material),
		schema: connectionsSchema(week),
		fallback,
		preferCache: options.sample,
		validate: (value): value is ConnectionsPayload =>
			validateConnections(value, { week, allowedPaths, maxSlide }),
	});

	const connections = resolveConnections(result.data, { courseId, week, concepts });
	return {
		source: result.source,
		summary: connections.length > 0 ? result.data.summary : '',
		connections,
	};
}

/**
 * Runs `load` and never throws: on failure (e.g. a D1 error) it tries `fallback` (the sample path),
 * and if that fails too or there is none, returns no connections so only this section is hidden.
 */
export async function safeWeekConnections(
	load: () => Promise<WeekAccumulation | null>,
	fallback: (() => Promise<WeekAccumulation | null>) | null,
): Promise<WeekAccumulation | null> {
	try {
		return await load();
	} catch (error) {
		console.warn('week connections: primary load failed', error);
		if (!fallback) return null;
		try {
			return await fallback();
		} catch {
			return null;
		}
	}
}
