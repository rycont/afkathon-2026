import { audioWindows } from './listen-windows';

// These globals are provided by the audio rendering thread, not the window.
declare const sampleRate: number;
declare const AudioWorkletProcessor: new () => { readonly port: MessagePort };
declare function registerProcessor(name: string, processor: typeof LectureProcessor): void;

class LectureProcessor extends AudioWorkletProcessor {
	private readonly windows = audioWindows(sampleRate, (window) => {
		this.port.postMessage({ type: 'window', ...window }, [window.samples.buffer]);
	});
	private stopping = false;

	constructor() {
		super();
		this.port.onmessage = () => {
			this.stopping = true;
			this.windows.finish();
			this.port.postMessage({ type: 'stopped' });
		};
	}

	process(inputs: Float32Array[][]) {
		if (this.stopping) return false;
		const samples = inputs[0]?.[0];
		if (samples) this.windows.push(samples);
		return true;
	}
}

registerProcessor('lecture-recorder', LectureProcessor);
