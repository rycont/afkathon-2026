import week1 from '../data/sample/week01.lecture.json' with { type: 'json' };
import week2 from '../data/sample/week02.lecture.json' with { type: 'json' };
import chunks1 from '../data/sample/week01.chunks.json' with { type: 'json' };
import chunks2 from '../data/sample/week02.chunks.json' with { type: 'json' };

// Fixtures were generated with sentence-level overlap. Preserve their text
// independently of the live transcript matcher.
function removeSampleOverlap(previous: string, current: string): string {
	const split = (text: string) => text.trim().match(/[^.!?…。！？]+[.!?…。！？]*\s*/gu) ?? [];
	const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[\p{P}\s]/gu, '');
	const tail = split(previous).map(normalize);
	const head = split(current);
	for (let count = Math.min(tail.length, head.length); count > 0; count--) {
		if (head.slice(0, count).every((sentence, i) => {
			const normalized = normalize(sentence);
			return normalized.length > 0 && normalized === tail[tail.length - count + i];
		})) return head.slice(count).join('').trim();
	}
	return current.trim();
}

export function sampleLecture(week: number) {
	const lecture = week === 1 ? week1 : week === 2 ? week2 : undefined;
	if (!lecture) return undefined;
	const { audio, chunks } = week === 1 ? chunks1 : chunks2;
	return {
		...lecture,
		audio,
		chunks: chunks.map((chunk, index) => ({
			...chunk,
			text: removeSampleOverlap(chunks[index - 1]?.text ?? '', chunk.text),
		})),
	};
}
