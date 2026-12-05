import workletUrl from './listen-worklet.ts?worker&url';
import type { AudioWindow } from './listen-windows';

const WAV_RATE = 16_000;

function toWav(samples: Float32Array, rate: number): Blob {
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
	view.setUint32(24, rate, true);
	view.setUint32(28, rate * 2, true);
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

export async function recordLecture(
	stream: MediaStream,
	onChunk: (index: number, end: number, audio: () => Blob) => void,
	onError: (error: unknown) => void,
) {
	const context = new AudioContext({ sampleRate: WAV_RATE });
	let source: MediaStreamAudioSourceNode;
	let processor: AudioWorkletNode;
	try {
		await context.audioWorklet.addModule(workletUrl);
		processor = new AudioWorkletNode(context, 'lecture-recorder', {
			channelCount: 1,
			channelCountMode: 'explicit',
		});
		source = context.createMediaStreamSource(stream);
		await context.resume();
	} catch (error) {
		await context.close();
		throw error;
	}

	const tracks = stream.getTracks();
	const { promise, resolve } = Promise.withResolvers<void>();
	let stopTimer: ReturnType<typeof setTimeout> | undefined;
	let closed = false;
	function close() {
		if (closed) return;
		closed = true;
		clearTimeout(stopTimer);
		processor.port.close();
		source.disconnect();
		processor.disconnect();
		for (const track of tracks) track.stop();
		void context.close().catch(() => {});
		resolve();
	}
	function fail(error: unknown) {
		if (closed) return;
		close();
		onError(error);
	}
	processor.port.onmessage = ({ data }: MessageEvent<({ type: 'window' } & AudioWindow) | { type: 'stopped' }>) => {
		if (data.type === 'stopped') close();
		else onChunk(data.index, data.end, () => toWav(data.samples, context.sampleRate));
	};
	processor.addEventListener('processorerror', fail, { once: true });
	for (const track of tracks) {
		track.addEventListener('ended', () => fail(new Error('마이크 연결이 끊어졌습니다.')), { once: true });
	}
	source.connect(processor);
	// The worklet leaves its output silent while processing microphone input.
	processor.connect(context.destination);

	return () => {
		if (!closed && stopTimer === undefined) {
			processor.port.postMessage('stop');
			stopTimer = setTimeout(() => fail(new Error('녹음 종료에 실패했습니다.')), 1500);
		}
		return promise;
	};
}
