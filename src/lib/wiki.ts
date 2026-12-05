// #19 과목 위키: OKF 항목 로딩(D1 + 예시 번들 폴백), 최소 frontmatter 파서, 마크다운 렌더러.
import { and, eq } from 'drizzle-orm';
import { concepts, courses, db } from '../db';
import { removedBlockKeys } from './okf';
import { summarizeBody } from './wiki-markdown';

/** Course slug used by the sample data path. */
export const SAMPLE_COURSE_SLUG = 'os';
export const SAMPLE_COURSE_TITLE = '운영체제';
/**
 * #63 Edits to the public sample course are kept per visitor (cookie), so one visitor's edit never
 * shows up for the next. They live under a hidden course so finish merges and OKF exports of `os`
 * never see them; the path is prefixed with the visitor id.
 */
export const VISITOR_COURSE_SLUG = 'os-visitor';
export const VISITOR_COOKIE = 'wiki_visitor';
const visitorPrefix = (visitor: string) => `v/${visitor}/`;
export const isVisitorId = (v: string | undefined): v is string => !!v && /^[\w-]{8,64}$/.test(v);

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
	/** true when this is the current visitor's own copy of a sample entry (#63). */
	own?: boolean;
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

/** Bundled sample entries (no D1): the fallback when a D1 read fails on the sample path. */
export function sampleEntries(): WikiEntry[] {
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
export async function loadWiki(
	id: string,
	visitor?: string,
): Promise<{ courseTitle: string; entries: WikiEntry[]; sample: boolean } | null> {
	if (id === VISITOR_COURSE_SLUG) return null;
	let course: Awaited<ReturnType<typeof findCourse>>;
	let rows: (typeof concepts.$inferSelect)[] = [];
	try {
		course = await findCourse(id);
		if (course) rows = await db.select().from(concepts).where(eq(concepts.courseId, course.id));
	} catch (error) {
		// The sample course must keep working when D1 is slow or down: show the bundled entries.
		if (id !== SAMPLE_COURSE_SLUG) throw error;
		console.warn('[wiki] Unable to read the course wiki; showing the bundled sample', error);
		course = null;
		rows = [];
	}
	if (!course && id !== SAMPLE_COURSE_SLUG) return null;
	// #76 Visitors' copies live in a hidden course; never serve it, however it is addressed (slug or id).
	if (course?.slug === VISITOR_COURSE_SLUG) return null;
	const isSample = id === SAMPLE_COURSE_SLUG || course?.slug === SAMPLE_COURSE_SLUG;
	const byPath = new Map<string, WikiEntry>();
	if (isSample) {
		for (const e of sampleEntries()) byPath.set(e.path, e);
	}
	if (course) {
		for (const r of rows) {
			if (r.path.endsWith('/index.md')) continue;
			byPath.set(r.path, toEntry(r.path, r.frontmatter as Frontmatter, r.body, true, r.updatedAt, r.title));
		}
	}
	const visitorCourse = course && isSample && isVisitorId(visitor)
		? await findCourse(VISITOR_COURSE_SLUG).catch(() => null)
		: null;
	if (visitorCourse && visitor) {
		const prefix = visitorPrefix(visitor);
		const rows = await db.select().from(concepts).where(eq(concepts.courseId, visitorCourse.id)).catch(() => []);
		for (const r of rows) {
			if (!r.path.startsWith(prefix)) continue;
			const path = r.path.slice(prefix.length);
			if (!byPath.has(path)) continue;
			byPath.set(path, { ...toEntry(path, r.frontmatter as Frontmatter, r.body, true, r.updatedAt, r.title), own: true });
		}
	}
	const entries = [...byPath.values()].sort(
		(a, b) => (Math.min(...a.weeks, 99) - Math.min(...b.weeks, 99)) || a.path.localeCompare(b.path),
	);
	return { courseTitle: course?.title ?? SAMPLE_COURSE_TITLE, entries, sample: isSample };
}

/**
 * Save an edited body over the version the editor was opened on; creates the sample course row on
 * first save. Returns the saved time, or null when the entry changed since `entry` was loaded
 * (another edit or a finish merge), so the caller can ask the user to review the newer version.
 */
export async function saveEntry(id: string, entry: WikiEntry, body: string, visitor?: string): Promise<number | null> {
	let course = await findCourse(id);
	const isSample = id === SAMPLE_COURSE_SLUG || course?.slug === SAMPLE_COURSE_SLUG;
	if (isSample && isVisitorId(visitor)) {
		await db.insert(courses)
			.values({ slug: VISITOR_COURSE_SLUG, title: `${SAMPLE_COURSE_TITLE} (방문자 수정본)` })
			.onConflictDoNothing();
		course = await findCourse(VISITOR_COURSE_SLUG);
	}
	if (!course) {
		await db
			.insert(courses)
			.values({ slug: SAMPLE_COURSE_SLUG, title: SAMPLE_COURSE_TITLE })
			.onConflictDoNothing();
		course = await findCourse(SAMPLE_COURSE_SLUG);
	}
	if (!course) throw new Error('course not found');
	const at = Date.now();
	const previous = entry.frontmatter.dismissed;
	const dismissed = [...new Set([
		...(Array.isArray(previous) ? previous : []),
		...removedBlockKeys(entry.body, body),
	])];
	const frontmatter: Frontmatter = {
		...entry.frontmatter,
		description: summarizeBody(body) ?? entry.frontmatter.description,
		edited: { by: 'user', at: new Date(at).toISOString() },
		...(dismissed.length ? { dismissed } : {}),
	};
	const own = isSample && isVisitorId(visitor);
	const path = own ? visitorPrefix(visitor) + entry.path : entry.path;
	// Write only over the exact version the editor showed, like the finish merge does.
	const written = (own ? entry.own : entry.stored) && entry.updatedAt !== null
		? await db.update(concepts)
			.set({ frontmatter, body, updatedAt: Math.max(at, entry.updatedAt + 1) })
			.where(and(eq(concepts.path, path), eq(concepts.updatedAt, entry.updatedAt)))
			.returning({ updatedAt: concepts.updatedAt })
		: await db.insert(concepts)
			.values({ path, courseId: course.id, title: entry.title, frontmatter, body, updatedAt: at })
			.onConflictDoNothing({ target: concepts.path })
			.returning({ updatedAt: concepts.updatedAt });
	return written[0]?.updatedAt ?? null;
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

export { renderMarkdown } from './wiki-markdown';
