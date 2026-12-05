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

function asList(value: unknown): unknown[] {
	return Array.isArray(value) ? value : [];
}

export function mergeOkf(existing: OkfDocument | undefined, incoming: OkfDocument): OkfDocument {
	if (!existing) return incoming;

	const oldLines = new Set(existing.body.split(/\r?\n/));
	const additions = incoming.body.split(/\r?\n/).filter((line) => !line.trim() || !oldLines.has(line));
	const appended = additions.join('\n').trim();

	const frontmatter = { ...incoming.frontmatter, ...existing.frontmatter };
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
