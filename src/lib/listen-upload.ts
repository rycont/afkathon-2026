export class UploadTooLargeError extends Error {}

export async function readUploadForm(request: Request, maxBytes: number): Promise<FormData> {
	if (Number(request.headers.get('content-length')) > maxBytes) throw new UploadTooLargeError();
	const reader = request.body?.getReader();
	if (!reader) throw new Error('Missing upload');

	const body = new Uint8Array(maxBytes);
	let length = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			if (length + value.byteLength > maxBytes) {
				void reader.cancel().catch(() => {});
				throw new UploadTooLargeError();
			}
			body.set(value, length);
			length += value.byteLength;
		}
	} finally {
		reader.releaseLock();
	}

	const type = request.headers.get('content-type') ?? '';
	return new Response(body.subarray(0, length), { headers: { 'content-type': type } }).formData();
}

export function pcmWavDuration(bytes: ArrayBuffer): number | undefined {
	const view = new DataView(bytes);
	const tag = (offset: number, value: number) => view.getUint32(offset) === value;
	if (view.byteLength < 44 || !tag(0, 0x52494646) || !tag(8, 0x57415645) ||
		view.getUint32(4, true) + 8 !== view.byteLength) return;

	let byteRate = 0;
	let blockAlign = 0;
	let audioLength = 0;
	let offset = 12;
	while (offset + 8 <= view.byteLength) {
		const size = view.getUint32(offset + 4, true);
		const start = offset + 8;
		const next = start + size + (size % 2);
		if (next > view.byteLength) return;
		if (tag(offset, 0x666d7420)) { // fmt
			if (byteRate || size < 16 || view.getUint16(start, true) !== 1) return;
			const channels = view.getUint16(start + 2, true);
			const sampleRate = view.getUint32(start + 4, true);
			byteRate = view.getUint32(start + 8, true);
			blockAlign = view.getUint16(start + 12, true);
			const bits = view.getUint16(start + 14, true);
			if (!channels || !sampleRate || ![8, 16, 24, 32].includes(bits) ||
				blockAlign !== channels * bits / 8 || byteRate !== sampleRate * blockAlign) return;
		} else if (tag(offset, 0x64617461)) { // data
			if (audioLength || !size) return;
			audioLength = size;
		}
		offset = next;
	}
	if (offset !== view.byteLength || !byteRate || !audioLength || audioLength % blockAlign) return;
	return audioLength / byteRate;
}
