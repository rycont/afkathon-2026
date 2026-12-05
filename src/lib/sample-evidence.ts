import week1Chunks from '../data/sample/week01.chunks.json' with { type: 'json' };
import week2Chunks from '../data/sample/week02.chunks.json' with { type: 'json' };
import { CHUNK_STEP_SECONDS } from './listen.ts';

const lastChunk: Record<number, number> = {
	1: week1Chunks.chunks.length - 1,
	2: week2Chunks.chunks.length - 1,
};

/**
 * The sample wiki cites raw files (`/sample/week01/lecture.mp3#t=44`, `slide-03.svg`), which open a
 * bare player or image with no way back (#47). Point them at the same moment in the sample lecture
 * page instead; any other resource is returned unchanged. Stored rows keep the original value.
 */
export function appEvidenceHref(resource: string): string {
	const match = /^\/sample\/week(\d{2})\/(lecture\.mp3(?:#t=(\d+))?|slide-(\d{2})\.svg|transcript\.md)$/.exec(resource);
	if (!match) return resource;
	const week = Number(match[1]);
	if (!(week in lastChunk)) return resource;
	const lecture = `/lecture/${week}?sample=1`;
	if (match[4]) return `${lecture}#slide-${Number(match[4])}`;
	if (match[3]) {
		const index = Math.min(Math.floor(Number(match[3]) / CHUNK_STEP_SECONDS), lastChunk[week]);
		return `${lecture}#chunk-${index}`;
	}
	return lecture;
}
