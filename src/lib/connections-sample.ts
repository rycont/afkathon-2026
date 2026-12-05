// #18 샘플 데이터 경로: 주차별 강의 자료와 미리 저장한 연결 목록.
// 여기 있는 주차만 연결 목록을 만들 수 있고, 나머지 주차는 비교할 자료가 없다.
import week02Connections from '../data/sample/week02.connections.json';
import week02Lecture from '../data/sample/week02.lecture.json';
import type { ConnectionsPayload, LectureMaterial } from './connections';

const materials: Record<number, LectureMaterial> = { 2: week02Lecture };
const cached: Record<number, ConnectionsPayload> = { 2: week02Connections };

export function sampleMaterial(week: number): LectureMaterial | null {
	return materials[week] ?? null;
}

export function sampleConnections(week: number): ConnectionsPayload | null {
	return cached[week] ?? null;
}

export type LaterWeekLink = { week: number; title: string; concepts: string[]; href: string };

/**
 * Later lectures that build on a wiki concept (#62), from the sample connection lists, so the
 * course wiki shows the accumulation even before that week's class is finished. Weeks the
 * concept already lists are skipped: its week badges cover them.
 */
export function laterWeekLinks(path: string, knownWeeks: number[]): LaterWeekLink[] {
	return Object.entries(cached).flatMap(([key, payload]) => {
		const week = Number(key);
		if (knownWeeks.includes(week)) return [];
		const concepts = [...new Set(payload.connections
			.filter((connection) => connection.to.path === path)
			.map((connection) => connection.from.concept))];
		if (concepts.length === 0) return [];
		return [{ week, title: materials[week]?.title ?? `${week}주차 강의`, concepts, href: `/lecture/${week}?sample=1#week-connections` }];
	});
}
