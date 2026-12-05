// @ts-check
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';

// SSR on Cloudflare Workers + Static Assets. D1 is reached through
// `import { env } from 'cloudflare:workers'` (see src/db/index.ts).
export default defineConfig({
	output: 'server',
	adapter: cloudflare({ imageService: 'passthrough' }),
	server: { port: 4321 },
	vite: {
		plugins: [tailwindcss()],
	},
});
