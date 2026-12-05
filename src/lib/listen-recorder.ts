import { CHUNK_SECONDS, CHUNK_STEP_SECONDS } from './listen';

const WAV_RATE = 16_000;

async function toWav(recording: Blob): Promise<Blob> {
	const decoder = new OfflineAudioContext(1, 1, WAV_RATE);
	const audio = await decoder.decodeAudioData(await recording.arrayBuffer());
	const samples = audio.getChannelData(0);
	const bytes = new ArrayBuffer(44 + samples.length * 2);
	const view = new DataView(bytes);
	const label = (offset: number, value: string) => {
		new Uint8Array(bytes, offset, value.length).set(new TextEncoder().encode(value));
	};
	label(0, 'RIFF');
	view.setUint32(4, bytes.byteLength - 8, true);
	label(8, 'WAVEfmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true); // PCM
	view.setUint16(22, 1, true); // Mono
	view.setUint32(24, WAV_RATE, true);
	view.setUint32(28, WAV_RATE * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	label(36, 'data');
	view.setUint32(40, samples.length * 2, true);
	for (const [index, sample] of samples.entries()) {
		const clamped = Math.max(-1, Math.min(1, sample));
		view.setInt16(44 + index * 2, clamped * (clamped < 0 ? 32768 : 32767), true);
	}
	return new Blob([bytes], { type: 'audio/wav' });
}

export function recordLecture(
	stream: MediaStream,
	upload: (index: number, end: number, audio: Blob) => Promise<void>,
	onError: (error: unknown) => void,
) {
	const active = new Map<MediaRecorder, () => void>();
	const startedAt = performance.now();
	let nextStart: number | undefined;
	let stopped = false;
	let failed = false;
	let lastEnd = 0;
	let queue = Promise.resolve();

	const stop = () => {
		stopped = true;
		window.clearTimeout(nextStart);
		for (const finish of active.values()) finish();
		for (const track of stream.getTracks()) track.stop();
		return queue;
	};

	const fail = (error: unknown) => {
		if (failed) return;
		failed = true;
		stop();
		onError(error);
	};

	function startChunk(index: number) {
		if (stopped) return;
		const recorder = new MediaRecorder(stream);
		const parts: Blob[] = [];
		let endTimer: number;

		// Schedule starts every 28 seconds and stops after 30 seconds. Each
		// recorder produces a complete container, including its own header.
		const start = index * CHUNK_STEP_SECONDS;
		const finish = () => {
			window.clearTimeout(endTimer);
			active.delete(recorder);
			const elapsed = (performance.now() - startedAt) / 1000;
			const end = Math.min(start + CHUNK_SECONDS, elapsed);
			if (recorder.state === 'inactive') return;
			const recording = new Promise<Blob>((resolve) => {
				recorder.addEventListener('stop', () => {
					resolve(new Blob(parts, { type: recorder.mimeType }));
				}, { once: true });
			});
			recorder.stop();
			// If the last recorder captured only the already submitted overlap,
			// there is no new audio to transcribe.
			if (failed || end <= Math.max(start, lastEnd)) return;
			lastEnd = end;
			queue = queue.then(async () => {
				const blob = await recording;
				if (!blob.size) throw new Error('녹음된 음성이 없습니다.');
				await upload(index, end, await toWav(blob));
			});
			void queue.catch(fail);
		};

		recorder.addEventListener('dataavailable', ({ data }) => parts.push(data));
		recorder.addEventListener('error', () => fail(new Error('마이크 녹음이 중단되었습니다.')));
		recorder.start();
		active.set(recorder, finish);
		endTimer = window.setTimeout(finish, CHUNK_SECONDS * 1000);
		nextStart = window.setTimeout(() => {
			try {
				startChunk(index + 1);
			} catch (error) {
				fail(error);
			}
		}, CHUNK_STEP_SECONDS * 1000);
	}

	startChunk(0);
	return stop;
}
