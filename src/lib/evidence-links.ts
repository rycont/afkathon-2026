import week1Chunks from '../data/sample/week01.chunks.json';
import week2Chunks from '../data/sample/week02.chunks.json';
import { chunkIndexAt } from './chunk-link';

export type EvidenceRef = { week?: number; slide: number; t?: string; quote?: string };
export type EvidenceLink = { label: string; href: string };

const lastChunkIndex: Record<number, number> = {
	1: week1Chunks.chunks.length - 1,
	2: week2Chunks.chunks.length - 1,
};

/**
 * Links for one piece of evidence: the cited slide, then the transcript chunk at its timestamp
 * (clamped to chunks that exist, #42). Evidence from another week points at that week's lecture
 * page; the week is only spelled out in the label when the evidence names it.
 */
export function evidenceLinks(entry: EvidenceRef, currentWeek: number, sample: boolean): EvidenceLink[] {
	const week = entry.week ?? currentWeek;
	const base = week === currentWeek ? '' : `/lecture/${week}${sample ? '?sample=1' : ''}`;
	const weekLabel = entry.week === undefined ? '' : `${week}주차 `;
	const links = [{ label: `${weekLabel}슬라이드 ${entry.slide}`, href: `${base}#slide-${entry.slide}` }];
	if (entry.t) {
		const chunk = chunkIndexAt(entry.t, lastChunkIndex[week] ?? 0);
		links.push({ label: entry.t, href: `${base}#chunk-${chunk}` });
	}
	return links;
}
