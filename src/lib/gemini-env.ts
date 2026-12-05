import { env } from 'cloudflare:workers';
import { generateJson, type GenerateOptions, type GenerateResult } from './gemini';

// Binds the client to Worker env. GEMINI_API_KEY is a secret (.dev.vars locally,
// `wrangler secret put` in production), so `wrangler types` only sees it when .dev.vars
// exists; read it as optional because the app must work on cached responses without it.
export function gemini<T>(opts: GenerateOptions<T>): Promise<GenerateResult<T>> {
	const { GEMINI_API_KEY } = env as { GEMINI_API_KEY?: string };
	return generateJson(opts, { apiKey: GEMINI_API_KEY, model: env.GEMINI_MODEL });
}
