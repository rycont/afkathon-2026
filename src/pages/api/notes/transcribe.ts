import type { APIRoute } from 'astro';
import { gemini } from '../../../lib/gemini-env';

// #49: turns a photo of handwritten notes into text for the note textarea. The student checks
// the text and then asks for feedback as usual, so this endpoint never stores anything.
export const prerender = false;

const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

type Transcription = { text: string };

const schema = {
	type: 'OBJECT',
	properties: { text: { type: 'STRING' } },
	required: ['text'],
};

const error = (message: string, status: number) => Response.json({ error: message }, { status });

export const POST: APIRoute = async ({ request }) => {
	const type = request.headers.get('content-type')?.split(';')[0].trim() ?? '';
	if (!IMAGE_TYPES.has(type)) return error('JPG, PNG, WEBP, HEIC 사진만 올릴 수 있어요.', 415);
	if (Number(request.headers.get('content-length')) > MAX_IMAGE_BYTES) {
		return error('사진이 너무 커요. 6MB 이하로 올려 주세요.', 413);
	}
	const image = new Uint8Array(await request.arrayBuffer());
	if (image.byteLength === 0) return error('사진 파일이 비어 있어요.', 400);
	if (image.byteLength > MAX_IMAGE_BYTES) return error('사진이 너무 커요. 6MB 이하로 올려 주세요.', 413);

	const result = await gemini<Transcription>({
		task: 'note-photo',
		parts: [
			{
				text: '대학 강의 시간에 손으로 쓴 필기 사진입니다. 사진에 적힌 내용만 줄 단위로 그대로 한국어 텍스트로 옮기세요. ' +
					'화살표는 →, 목록은 줄바꿈으로 적고, 사진에 없는 내용은 추가하거나 고치지 마세요. 읽을 수 없으면 빈 문자열을 반환하세요.',
			},
			{ inlineData: { mimeType: type, data: Buffer.from(image).toString('base64') } },
		],
		schema,
		fallback: { text: '' },
		validate: (value): value is Transcription =>
			typeof value === 'object' && value !== null && typeof (value as Transcription).text === 'string',
		timeoutMs: 20000,
	});
	const text = result.data.text.trim();
	if (result.source === 'fallback' || !text) {
		return error('사진에서 필기를 읽지 못했어요. 글씨가 잘 보이게 다시 찍거나 직접 입력해 주세요.', 422);
	}
	return Response.json({ text });
};
