import week1 from '../data/sample/week01.lecture.json' with { type: 'json' };
import week2 from '../data/sample/week02.lecture.json' with { type: 'json' };
import chunks1 from '../data/sample/week01.chunks.json' with { type: 'json' };
import chunks2 from '../data/sample/week02.chunks.json' with { type: 'json' };
import { removeOverlap } from './listen.ts';

export function sampleLecture(week: number) {
	const lecture = week === 1 ? week1 : week === 2 ? week2 : undefined;
	if (!lecture) return undefined;
	const { audio, chunks } = week === 1 ? chunks1 : chunks2;
	return {
		...lecture,
		audio,
		chunks: chunks.map((chunk, index) => ({
			...chunk,
			text: removeOverlap(chunks[index - 1]?.text ?? '', chunk.text),
		})),
	};
}
