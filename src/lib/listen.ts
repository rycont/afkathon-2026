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
