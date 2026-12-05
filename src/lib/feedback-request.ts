export const FEEDBACK_BODY_MAX_BYTES = 16 * 1024;

export class FeedbackBodyTooLarge extends Error {}

export async function readFeedbackBody(request: Request): Promise<unknown> {
	if (Number(request.headers.get('content-length')) > FEEDBACK_BODY_MAX_BYTES) {
		throw new FeedbackBodyTooLarge();
	}

	const reader = request.body?.getReader();
	if (!reader) return null;

	const bytes = new Uint8Array(FEEDBACK_BODY_MAX_BYTES);
	let length = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			if (length + value.byteLength > FEEDBACK_BODY_MAX_BYTES) {
				void reader.cancel().catch(() => {});
				throw new FeedbackBodyTooLarge();
			}
			bytes.set(value, length);
			length += value.byteLength;
		}
		return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length)));
	} finally {
		reader.releaseLock();
	}
}
