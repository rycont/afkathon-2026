export const CHUNK_SECONDS = 30;
export const CHUNK_STEP_SECONDS = 28;

export type ListenChunk = {
	index: number;
	start: number;
	end: number;
	text: string;
	slide: number;
};

function timestamp(seconds: number): string {
	const whole = Math.floor(seconds);
	return [Math.floor(whole / 60), whole % 60].map((part) => String(part).padStart(2, '0')).join(':');
}

export function chunkRange(start: number, end: number): string {
	return `${timestamp(start)}–${timestamp(end)}`;
}

export function removeOverlap(previous: string, current: string): string {
	const words = (text: string) => [...text.matchAll(/[\p{L}\p{M}\p{N}]+(?:[’'\p{Pd}][\p{L}\p{M}\p{N}]+)*/gu)];
	const normalize = (word: string) => word.normalize('NFKC').toLowerCase();
	const tail = words(previous).map(([word]) => normalize(word));
	const head = words(current);
	const normalizedHead = head.map(([word]) => normalize(word));
	for (let count = Math.min(tail.length, head.length); count > 0; count--) {
		const tailStart = tail.length - count;
		if (normalizedHead.slice(0, count).every((word, i) => word === tail[tailStart + i])) {
			const lastWord = head[count - 1];
			return current.slice(lastWord.index + lastWord[0].length).replace(/^[\s,.!?;:…。！？]+/u, '').trimEnd();
		}
	}
	return current.trim();
}
