// Encodes a 16-bit mono PCM WAV (from tts-lecture.ps1) to MP3 for public/sample/weekNN/lecture.mp3.
// Usage: node scripts/sample/encode-mp3.mjs <input.wav> <output.mp3>
import { readFileSync, writeFileSync } from 'node:fs';
import { Mp3Encoder } from '@breezystack/lamejs';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
	console.error('Usage: node scripts/sample/encode-mp3.mjs <input.wav> <output.mp3>');
	process.exit(1);
}

const wav = readFileSync(input);
const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);

// Walk RIFF chunks to find "fmt " and "data".
let offset = 12;
let sampleRate = 0;
let channels = 0;
let bits = 0;
let dataStart = 0;
let dataLength = 0;
while (offset + 8 <= wav.length) {
	const id = wav.toString('ascii', offset, offset + 4);
	const size = view.getUint32(offset + 4, true);
	if (id === 'fmt ') {
		channels = view.getUint16(offset + 10, true);
		sampleRate = view.getUint32(offset + 12, true);
		bits = view.getUint16(offset + 22, true);
	} else if (id === 'data') {
		dataStart = offset + 8;
		dataLength = Math.min(size, wav.length - dataStart);
		break;
	}
	offset += 8 + size + (size % 2);
}
if (channels !== 1 || bits !== 16 || !dataStart) {
	console.error(`Unsupported WAV: channels=${channels} bits=${bits}`);
	process.exit(1);
}

const samples = new Int16Array(wav.buffer.slice(wav.byteOffset + dataStart, wav.byteOffset + dataStart + dataLength));
const encoder = new Mp3Encoder(1, sampleRate, 48);
const parts = [];
const block = 1152;
for (let i = 0; i < samples.length; i += block) {
	const buf = encoder.encodeBuffer(samples.subarray(i, i + block));
	if (buf.length) parts.push(Buffer.from(buf));
}
const tail = encoder.flush();
if (tail.length) parts.push(Buffer.from(tail));
const mp3 = Buffer.concat(parts);
writeFileSync(output, mp3);
console.log(`${output}: ${(mp3.length / 1024).toFixed(0)} KiB, ${(samples.length / sampleRate).toFixed(1)} s @ ${sampleRate} Hz`);
