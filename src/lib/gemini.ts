// Server-only Gemini client. Every AI feature calls generateJson(); it never throws for
// Gemini-side problems and instead returns the caller's cached fallback, so the judge-bot
// flow keeps working without a key, on timeouts, and on malformed model output.
// Uses the REST API directly (no SDK) so it runs unchanged on Workers and in Node tests.

export type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

export interface GeminiConfig {
	apiKey?: string;
	model?: string;
	fetch?: typeof fetch;
}

export interface GenerateOptions<T> {
	/** Task name, part of the cache key (e.g. "feedback", "transcribe"). */
	task: string;
	/** Prompt parts: text, images, or audio as inline base64. */
	parts: Part[];
	/** Response schema in Gemini's OpenAPI subset; the model must return JSON matching it. */
	schema?: Record<string, unknown>;
	/** Pre-saved response used when Gemini is unavailable, slow, or returns unusable output. */
	fallback: T | (() => T);
	/** Return the fallback without calling Gemini (sample-data path). */
	preferCache?: boolean;
	/** Rejects model output that parses as JSON but has the wrong shape. */
	validate?: (value: unknown) => value is T;
	timeoutMs?: number;
}

export type ResultSource = 'gemini' | 'memo' | 'fallback';

export interface GenerateResult<T> {
	data: T;
	source: ResultSource;
	/** Why the fallback was used; absent when source is not "fallback". */
	reason?: string;
}

const DEFAULT_TIMEOUT_MS = 8000;
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

// Per-isolate memo of successful responses so identical requests do not spend credits twice.
const MEMO_LIMIT = 200;
const memo = new Map<string, unknown>();

export function clearMemo(): void {
	memo.clear();
}

export async function cacheKey(task: string, model: string, parts: Part[], schema?: object): Promise<string> {
	const input = JSON.stringify({ model, parts, schema });
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
	const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
	return `${task}:${hex}`;
}

export async function generateJson<T>(opts: GenerateOptions<T>, config: GeminiConfig): Promise<GenerateResult<T>> {
	const fallback = (reason: string): GenerateResult<T> => ({
		data: typeof opts.fallback === 'function' ? (opts.fallback as () => T)() : opts.fallback,
		source: 'fallback',
		reason,
	});

	if (opts.preferCache) return fallback('preferCache');
	if (!config.apiKey || !config.model) return fallback('missing GEMINI_API_KEY or GEMINI_MODEL');

	const key = await cacheKey(opts.task, config.model, opts.parts, opts.schema);
	if (memo.has(key)) return { data: memo.get(key) as T, source: 'memo' };

	const body = {
		contents: [{ role: 'user', parts: opts.parts }],
		generationConfig: {
			responseMimeType: 'application/json',
			...(opts.schema ? { responseSchema: opts.schema } : {}),
		},
	};

	let text: string | undefined;
	try {
		const res = await (config.fetch ?? fetch)(`${API_BASE}/${encodeURIComponent(config.model)}:generateContent`, {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'x-goog-api-key': config.apiKey },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS),
		});
		if (!res.ok) return logged(fallback(`HTTP ${res.status}`), opts.task);
		const json = (await res.json()) as {
			candidates?: { content?: { parts?: { text?: string }[] } }[];
		};
		text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
	} catch (err) {
		const reason = err instanceof Error && err.name === 'TimeoutError' ? 'timeout' : `request failed: ${String(err)}`;
		return logged(fallback(reason), opts.task);
	}

	if (!text) return logged(fallback('empty response'), opts.task);

	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch {
		return logged(fallback('invalid JSON'), opts.task);
	}
	if (opts.validate && !opts.validate(parsed)) return logged(fallback('schema mismatch'), opts.task);

	if (memo.size >= MEMO_LIMIT) memo.delete(memo.keys().next().value!);
	memo.set(key, parsed);
	return { data: parsed as T, source: 'gemini' };
}

function logged<T>(result: GenerateResult<T>, task: string): GenerateResult<T> {
	console.warn(`[gemini] ${task}: using fallback (${result.reason})`);
	return result;
}
