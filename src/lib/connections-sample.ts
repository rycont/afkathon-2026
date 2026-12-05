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
