type Metadata = Record<string, unknown>;

export type OkfFile = {
	path: string;
	content: string;
};

export type OkfDocument = {
	path: string;
	frontmatter: Metadata & { type: string };
	body: string;
};

export function isConceptPath(path: string): boolean {
	return /^course\/concepts\/[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(path) &&
		!path.endsWith('/index.md') && !path.endsWith('/log.md');
}

export function isOkfDocumentPath(path: string): boolean {
	return isConceptPath(path) || /^course\/lectures\/week\d{2}\.md$/.test(path);
}

function readScalar(text: string): unknown {
	// Emitted values are JSON, which is also valid YAML flow syntax.
	try {
		return JSON.parse(text);
	} catch {
		if (text.startsWith('[') && text.endsWith(']')) {
			return text.slice(1, -1).split(',').map((item) => readScalar(item.trim()));
		}
		if (text.startsWith('{') && text.endsWith('}')) {
			return Object.fromEntries(text.slice(1, -1).split(',').map((entry) => readField(entry.trim())));
		}
		return text;
	}
}

function readField(line: string): [string, unknown] {
	const field = /^([\w-]+):\s*(.*)$/.exec(line);
	if (!field) throw new Error('Invalid OKF frontmatter field');
	return [field[1], readScalar(field[2])];
}

export function parseOkf({ path, content }: OkfFile): OkfDocument {
	const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/.exec(content);
	if (!match || !isOkfDocumentPath(path)) throw new Error('Invalid OKF document');

	const metadata: [string, unknown][] = [];
	let sources: Metadata[] | undefined;
	for (const line of match[1].split(/\r?\n/)) {
		if (!line.trim()) continue;
		if (line === 'sources:') {
			sources = [];
			metadata.push(['sources', sources]);
		} else if (sources && line.startsWith('  - ')) {
			sources.push(Object.fromEntries([readField(line.slice(4))]));
		} else if (sources?.length && line.startsWith('    ')) {
			Object.assign(sources[sources.length - 1], Object.fromEntries([readField(line.slice(4))]));
		} else {
			sources = undefined;
			metadata.push(readField(line));
		}
	}

	const { type, ...frontmatter } = Object.fromEntries(metadata);
	if (typeof type !== 'string' || !type.trim()) throw new Error('OKF type is required');
	return { path, frontmatter: { type, ...frontmatter }, body: match[2] };
}

export function serializeOkf({ path, frontmatter, body }: OkfDocument): OkfFile {
	const yaml = Object.entries(frontmatter)
		.filter(([, value]) => value !== undefined)
		.map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
		.join('\n');
	return { path, content: `---\n${yaml}\n---\n${body}` };
}

/** Stored documents over the bundled sample, per path (the wiki pages use the same rule). */
export function overlayOkfFiles(sample: OkfFile[], stored: OkfFile[]): OkfFile[] {
	const files = new Map(sample.filter(({ path }) => isOkfDocumentPath(path)).map((file) => [file.path, file]));
	for (const file of stored) files.set(file.path, file);
	return [...files.values()].sort((a, b) => a.path.localeCompare(b.path));
}

function asList(value: unknown): unknown[] {
	return Array.isArray(value) ? value : [];
}

function markdownBlocks(body: string): string[] {
	const blocks: string[] = [];
	let lines: string[] = [];
	let fence = '';
	let footnote = false;
	function flush() {
		const block = lines.join('\n').trim();
		if (block) blocks.push(block);
		lines = [];
	}

	for (const line of body.split(/\r?\n/)) {
		const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
		if (fence) {
			lines.push(line);
			if (marker && marker[1].startsWith(fence) && !marker[2].trim()) fence = '';
			continue;
		}
		const startsFootnote = /^ {0,3}\[\^[^\]]+\]:/.test(line);
		if (/^ {0,3}#{1,6}(?:[ \t]|$)/.test(line) || startsFootnote ||
			(footnote && line.trim() && !/^(?: {4}|\t)/.test(line))) {
			flush();
			footnote = startsFootnote;
		}
		if (marker) fence = marker[1];
		lines.push(line);
	}
	flush();
	return blocks;
}

/** Short, stable FNV-1a key for a markdown block; stored instead of the block text itself. */
function blockKey(block: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < block.length; i++) {
		hash ^= block.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Keys of the blocks a user edit removed or rewrote, so a later merge does not bring them back. */
export function removedBlockKeys(before: string, after: string): string[] {
	const kept = new Set(markdownBlocks(after));
	return [...new Set(markdownBlocks(before).filter((block) => !kept.has(block)).map(blockKey))];
}

export function mergeOkf(existing: OkfDocument | undefined, incoming: OkfDocument): OkfDocument {
	if (!existing) return incoming;

	const oldBlocks = new Set(markdownBlocks(existing.body));
	// `dismissed` holds keys of blocks the user deleted or rewrote in the wiki editor.
	const dismissed = new Set(asList(existing.frontmatter.dismissed));
	const additions = [...new Set(markdownBlocks(incoming.body))]
		.filter((block) => !oldBlocks.has(block) && !dismissed.has(blockKey(block)));
	const appended = additions.join('\n\n');

	const frontmatter = { ...existing.frontmatter };
	for (const [key, value] of Object.entries(incoming.frontmatter)) {
		if (!Object.hasOwn(frontmatter, key)) frontmatter[key] = value;
	}
	for (const field of ['tags', 'weeks', 'sources']) {
		if (!(field in frontmatter)) continue;
		const values = new Map<unknown, unknown>();
		for (const value of [...asList(existing.frontmatter[field]), ...asList(incoming.frontmatter[field])]) {
			const key = field === 'sources' && typeof value === 'object' && value !== null && 'id' in value
				? value.id
				: JSON.stringify(value);
			if (!values.has(key)) values.set(key, value);
		}
		frontmatter[field] = [...values.values()];
	}

	return {
		path: existing.path,
		frontmatter,
		body: appended ? `${existing.body}\n\n${appended}\n` : existing.body,
	};
}

export type OkfChange = 'created' | 'refined' | 'unchanged';

/** Merges `incoming` into `existing` and classifies what the merge did to the wiki entry. */
export function mergeOkfChange(
	existing: OkfDocument | undefined,
	incoming: OkfDocument,
): { merged: OkfDocument; action: OkfChange } {
	const merged = mergeOkf(existing, incoming);
	if (!existing) return { merged, action: 'created' };
	const same = merged.body === existing.body &&
		JSON.stringify(merged.frontmatter) === JSON.stringify(existing.frontmatter);
	return { merged, action: same ? 'unchanged' : 'refined' };
}
