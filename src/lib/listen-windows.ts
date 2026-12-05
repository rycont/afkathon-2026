import { CHUNK_SECONDS, CHUNK_STEP_SECONDS } from './listen.ts';

export type AudioWindow = {
	index: number;
	end: number;
	samples: Float32Array<ArrayBuffer>;
};

export function audioWindows(rate: number, emit: (window: AudioWindow) => void) {
	const size = rate * CHUNK_SECONDS;
	const step = rate * CHUNK_STEP_SECONDS;
	const buffer = new Float32Array(size);
	let filled = 0;
	let index = 0;

	function send() {
		emit({ index, end: (index * step + filled) / rate, samples: buffer.slice(0, filled) });
	}

	return {
		push(samples: Float32Array) {
			let offset = 0;
			while (offset < samples.length) {
				const count = Math.min(samples.length - offset, size - filled);
				buffer.set(samples.subarray(offset, offset + count), filled);
				offset += count;
				filled += count;
				if (filled === size) {
					send();
					buffer.copyWithin(0, step);
					filled = size - step;
					index++;
				}
			}
		},
		finish() {
			if (filled > (index === 0 ? 0 : size - step)) send();
		},
	};
}
