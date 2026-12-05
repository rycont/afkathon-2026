// #19 코스 위키: OKF 항목 로딩(D1 + 예시 번들 폴백), 최소 frontmatter 파서, 마크다운 렌더러.
import { eq } from 'drizzle-orm';
import { concepts, courses, db } from '../db';
import { isSafeHref } from './safe-href';

/** Course slug used by the sample data path. */
export const SAMPLE_COURSE_SLUG = 'os';
export const SAMPLE_COURSE_TITLE = '운영체제';

export type Source = { id: string; resource?: string; title?: string };
export type Frontmatter = {
	type: string;
	title?: string;
	description?: string;
	tags?: string[];
	weeks?: number[];
	week?: number;
	sources?: Source[];
	generated?: { by?: string; at?: string };
	edited?: { by?: string; at?: string };
} & Record<string, unknown>;

export type WikiEntry = {
	/** OKF path, e.g. course/concepts/pcb.md */
	path: string;
	/** URL slug, e.g. concepts/pcb */
	slug: string;
	title: string;
	frontmatter: Frontmatter;
	body: string;
	weeks: number[];
	/** true when the row lives in D1 (saved or seeded), false for the bundled sample fallback. */
	stored: boolean;
	updatedAt: number | null;
};

// Sample fallback until the seed script (#22) has filled D1: the same after-week01 bundle it seeds.
const sampleFiles = import.meta.glob('../data/sample/wiki/after-week01/course/**/*.md', {
	query: '?raw',
	import: 'default',
	eager: true,
}) as Record<string, string>;

function parseScalar(raw: string): unknown {
	const v = raw.trim();
	if (v.startsWith('[') && v.endsWith(']')) {
		return v
			.slice(1, -1)
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean)
			.map(parseScalar);
	}
	if (v.startsWith('{') && v.endsWith('}')) {
		const obj: Record<string, unknown> = {};
		for (const part of v.slice(1, -1).split(',')) {
			const i = part.indexOf(':');
			if (i > 0) obj[part.slice(0, i).trim()] = parseScalar(part.slice(i + 1));
		}
		return obj;
	}
	if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
	return v.replace(/^(["'])(.*)\1$/, '$2');
}

/** Minimal YAML subset used by the OKF sample files: scalars, inline [..]/{..}, and lists of maps. */
export function parseOkf(text: string): { frontmatter: Frontmatter; body: string } {
	const m = text.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
	if (!m) return { frontmatter: { type: 'Concept' }, body: text };
	const fm: Record<string, unknown> = {};
	let listKey = '';
	let item: Record<string, unknown> | null = null;
	for (const line of m[1].split('\n')) {
		const top = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
		if (top) {
			listKey = '';
			if (top[2] === '') {
				listKey = top[1];
				fm[listKey] = [];
			} else fm[top[1]] = parseScalar(top[2]);
			continue;
		}
		const li = line.match(/^\s+-\s+([\w-]+):\s*(.*)$/);
		if (li && listKey) {
			item = { [li[1]]: parseScalar(li[2]) };
			(fm[listKey] as unknown[]).push(item);
			continue;
		}
		const kv = line.match(/^\s+([\w-]+):\s*(.*)$/);
		if (kv && item) item[kv[1]] = parseScalar(kv[2]);
	}
	return { frontmatter: { type: 'Concept', ...fm } as Frontmatter, body: m[2].replace(/^\n+/, '') };
}

export const pathToSlug = (path: string) => path.replace(/^course\//, '').replace(/\.md$/, '');
export const slugToPath = (slug: string) => `course/${slug}.md`;

function weeksOf(fm: Frontmatter): number[] {
	if (Array.isArray(fm.weeks)) return fm.weeks.map(Number).filter((n) => n > 0);
	if (typeof fm.week === 'number') return [fm.week];
	return [];
}

function toEntry(
	path: string,
	frontmatter: Frontmatter,
	body: string,
	stored: boolean,
	updatedAt: number | null,
	title?: string,
): WikiEntry {
	return {
		path,
		slug: pathToSlug(path),
		title: title ?? String(frontmatter.title ?? pathToSlug(path)),
		frontmatter,
		body,
		weeks: weeksOf(frontmatter),
		stored,
		updatedAt,
	};
}

function sampleEntries(): WikiEntry[] {
	return Object.entries(sampleFiles)
		.map(([file, text]) => {
			const path = 'course/' + file.split('/course/')[1];
			const { frontmatter, body } = parseOkf(text);
			return toEntry(path, frontmatter, body, false, null);
		})
		.filter((e) => !e.path.endsWith('/index.md'));
}

/** Course row by slug or numeric id; null when it is not in D1. */
export async function findCourse(id: string) {
	const rows = await db.select().from(courses);
	return rows.find((c) => c.slug === id || String(c.id) === id) ?? null;
}

/** D1 rows of the course merged over the sample bundle (D1 wins per path). Null = unknown course. */
export async function loadWiki(id: string): Promise<{ courseTitle: string; entries: WikiEntry[] } | null> {
	const course = await findCourse(id);
	if (!course && id !== SAMPLE_COURSE_SLUG) return null;
	const byPath = new Map<string, WikiEntry>();
	if (id === SAMPLE_COURSE_SLUG || course?.slug === SAMPLE_COURSE_SLUG) {
		for (const e of sampleEntries()) byPath.set(e.path, e);
	}
	if (course) {
		const rows = await db.select().from(concepts).where(eq(concepts.courseId, course.id));
		for (const r of rows) {
			if (r.path.endsWith('/index.md')) continue;
			byPath.set(r.path, toEntry(r.path, r.frontmatter as Frontmatter, r.body, true, r.updatedAt, r.title));
		}
	}
	const entries = [...byPath.values()].sort(
		(a, b) => (Math.min(...a.weeks, 99) - Math.min(...b.weeks, 99)) || a.path.localeCompare(b.path),
	);
	return { courseTitle: course?.title ?? SAMPLE_COURSE_TITLE, entries };
}

/** Save an edited body; creates the sample course row on first save. Returns the saved time. */
export async function saveEntry(id: string, entry: WikiEntry, body: string): Promise<number> {
	let course = await findCourse(id);
	if (!course) {
		await db
			.insert(courses)
			.values({ slug: SAMPLE_COURSE_SLUG, title: SAMPLE_COURSE_TITLE })
			.onConflictDoNothing();
		course = await findCourse(SAMPLE_COURSE_SLUG);
	}
	if (!course) throw new Error('course not found');
	const at = Date.now();
	const frontmatter = { ...entry.frontmatter, edited: { by: 'user', at: new Date(at).toISOString() } };
	await db
		.insert(concepts)
		.values({ path: entry.path, courseId: course.id, title: entry.title, frontmatter, body, updatedAt: at })
		.onConflictDoUpdate({ target: concepts.path, set: { frontmatter, body, updatedAt: at } });
	return at;
}

export function formatKst(value: number | string | undefined | null): string {
	if (value == null || value === '') return '';
	const d = new Date(value);
	if (Number.isNaN(d.getTime())) return '';
	return new Intl.DateTimeFormat('ko-KR', {
		timeZone: 'Asia/Seoul',
		year: 'numeric',
		month: 'long',
		day: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
	}).format(d);
}

// ---- Markdown (subset used by the OKF files) ----

const esc = (s: string) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(text: string, courseId: string): string {
	let s = esc(text);
	s = s.replace(/\[\^([\w-]+)\]/g, (_, id) => `<sup><a href="#src-${id}" class="text-primary underline">[근거]</a></sup>`);
	s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href: string) => {
		const okf = href.match(/^\/?course\/(.+)\.md$/);
		const url = okf ? `/courses/${courseId}/wiki/${okf[1]}` : href;
		// Wiki bodies come from user edits and model output: render links only for http(s),
		// site-relative and in-page URLs, so `javascript:` and other schemes cannot run.
		if (!isSafeHref(url)) return label;
		return `<a href="${url}" class="text-primary underline underline-offset-2">${label}</a>`;
	});
	s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
	return s;
}

/** Renders the body; footnote definitions are returned separately as evidence. */
export function renderMarkdown(body: string, courseId: string): { html: string; notes: { id: string; text: string }[] } {
	const notes: { id: string; text: string }[] = [];
	const out: string[] = [];
	const lines = body.replace(/\r\n/g, '\n').split('\n');
	let list = false;
	const closeList = () => {
		if (list) out.push('</ul>');
		list = false;
	};
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const fn = line.match(/^\[\^([\w-]+)\]:\s*(.*)$/);
		if (fn) {
			notes.push({ id: fn[1], text: fn[2] });
			continue;
		}
		const h = line.match(/^(#{1,4})\s+(.*)$/);
		if (h) {
			closeList();
			out.push(`<h3 class="mt-4 text-base font-semibold">${inline(h[2], courseId)}</h3>`);
			continue;
		}
		const li = line.match(/^\s*[-*]\s+(.*)$/);
		if (li) {
			if (!list) out.push('<ul class="list-disc space-y-1 pl-5">');
			list = true;
			out.push(`<li>${inline(li[1], courseId)}</li>`);
			continue;
		}
		if (line.trim().startsWith('|')) {
			closeList();
			const rows: string[][] = [];
			while (i < lines.length && lines[i].trim().startsWith('|')) {
				const cells = lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
				if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
				i++;
			}
			i--;
			const [head, ...rest] = rows;
			out.push(
				'<div class="overflow-x-auto"><table class="table text-sm"><thead><tr>' +
					head.map((c) => `<th>${inline(c, courseId)}</th>`).join('') +
					'</tr></thead><tbody>' +
					rest.map((r) => '<tr>' + r.map((c) => `<td>${inline(c, courseId)}</td>`).join('') + '</tr>').join('') +
					'</tbody></table></div>',
			);
			continue;
		}
		closeList();
		if (line.trim()) out.push(`<p>${inline(line, courseId)}</p>`);
	}
	closeList();
	return { html: out.join('\n'), notes };
}
