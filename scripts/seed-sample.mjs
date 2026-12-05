// Seeds the sample course (운영체제, weeks 1–2) into D1 from src/data/sample.
// Usage: node scripts/seed-sample.mjs --local | --remote
//
// Inserts missing sample records and keeps existing rows, including user edits; only sample wiki
// rows whose text was stored with a broken encoding (U+FFFD) are replaced with the bundled text.
// Look lectures up by (course slug, week) so new installations can assign their own IDs.

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const COURSE_SLUG = 'os';
const COURSE_TITLE = '운영체제';
const WEEKS = [1, 2];
// Wiki state the demo starts from: week 1 already summarized, so loading week 2 can show links back.
const WIKI_BUNDLE = 'wiki/after-week01';

const target = process.argv[2];
if (target !== '--local' && target !== '--remote') {
	console.error('usage: node scripts/seed-sample.mjs --local | --remote');
	process.exit(1);
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const wrangler = join(dirname(require.resolve('wrangler/package.json')), 'bin/wrangler.js');
const dataDir = join(root, 'src/data/sample');
const readJson = (name) => JSON.parse(readFileSync(join(dataDir, name), 'utf8'));
const pad = (n) => String(n).padStart(2, '0');

const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
const json = (v) => q(JSON.stringify(v));
const courseId = `(SELECT id FROM courses WHERE slug = ${q(COURSE_SLUG)})`;
const lectureId = (week) => `(SELECT id FROM lectures WHERE course_id = ${courseId} AND week = ${week})`;

const sql = [];

const now = Date.now();
sql.push(`INSERT INTO courses (slug, title, created_at) VALUES (${q(COURSE_SLUG)}, ${q(COURSE_TITLE)}, ${now}) ON CONFLICT (slug) DO NOTHING;`);

const counts = { lectures: 0, slides: 0, transcript_chunks: 0, concepts: 0 };
for (const week of WEEKS) {
	const ww = `week${pad(week)}`;
	const lecture = readJson(`${ww}.lecture.json`);
	const timings = readJson(`${ww}.timings.json`);
	const { chunks } = readJson(`${ww}.chunks.json`);

	sql.push(
		`INSERT INTO lectures (course_id, week, title, slides_path, audio_path, duration_s, created_at) VALUES (${courseId}, ${week}, ${q(lecture.title)}, ${q(`/sample/${ww}/`)}, ${q(`/sample/${ww}/lecture.mp3`)}, ${timings.duration}, ${now}) ON CONFLICT (course_id, week) DO NOTHING;`,
	);
	counts.lectures++;

	for (const slide of lecture.slides) {
		sql.push(
			`INSERT INTO slides (lecture_id, slide_index, title, image_path) VALUES (${lectureId(week)}, ${slide.n}, ${q(slide.title)}, ${q(`/sample/${ww}/slide-${pad(slide.n)}.svg`)}) ON CONFLICT (lecture_id, slide_index) DO NOTHING;`,
		);
		counts.slides++;
	}

	for (const c of chunks) {
		sql.push(
			`INSERT INTO transcript_chunks (lecture_id, chunk_index, start_s, end_s, text, slide_index, created_at) VALUES (${lectureId(week)}, ${c.index}, ${c.start}, ${c.end}, ${q(c.text)}, ${c.slide}, ${now}) ON CONFLICT (lecture_id, chunk_index) DO NOTHING;`,
		);
		counts.transcript_chunks++;
	}
}

const bundle = join(dataDir, WIKI_BUNDLE);
const listMd = (dir) =>
	readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
		e.isDirectory() ? listMd(join(dir, e.name)) : e.name.endsWith('.md') ? [join(dir, e.name)] : [],
	);
const conceptPaths = listMd(join(bundle, 'course'))
	.map((file) => [file, relative(bundle, file).replaceAll('\\', '/')])
	.filter(([, path]) => !path.endsWith('/index.md')); // Directory listings, not concepts (OKF §4).
// #70 A sample row saved with a broken text encoding (U+FFFD) is not a user edit worth keeping:
// drop it so the insert below restores the bundled text. Every other row, edits included, stays.
const corrupted = (column) => `instr(${column}, char(65533)) > 0`;
sql.push(
	`DELETE FROM concepts WHERE course_id = ${courseId} AND path IN (${conceptPaths.map(([, path]) => q(path)).join(', ')}) AND (${['body', 'title', 'frontmatter'].map(corrupted).join(' OR ')});`,
);
for (const [file, path] of conceptPaths) {
	const { frontmatter, body } = splitFrontmatter(readFileSync(file, 'utf8'), path);
	sql.push(
		`INSERT INTO concepts (path, course_id, title, frontmatter, body, updated_at) VALUES (${q(path)}, ${courseId}, ${q(frontmatter.title)}, ${json(frontmatter)}, ${q(body)}, ${now}) ON CONFLICT (path) DO NOTHING;`,
	);
	counts.concepts++;
}

const outDir = mkdtempSync(join(tmpdir(), 'afk-seed-'));
try {
	const sqlFile = join(outDir, 'seed.sql');
	writeFileSync(sqlFile, sql.join('\n') + '\n');
	execFileSync(process.execPath, [wrangler, 'd1', 'execute', 'DB', target, '--file', sqlFile, '--yes'], { cwd: root, stdio: 'inherit' });
	console.log(`Checked sample records for ${COURSE_TITLE} (${COURSE_SLUG}) in ${target.slice(2)}:`, counts);
} finally {
	rmSync(outDir, { recursive: true, force: true });
}

/**
 * Splits OKF frontmatter from the body. The bundles are generated by our own pipeline, so this
 * handles only the YAML they use: scalars, flow lists/maps, and a block list of flat maps.
 * Anything else throws, so a format change fails loudly instead of seeding wrong data.
 */
function splitFrontmatter(text, path) {
	text = text.replaceAll('\r\n', '\n');
	const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
	if (!m) throw new Error(`${path}: missing frontmatter`);
	const fm = {};
	let listKey = null;
	for (const line of m[1].split('\n')) {
		if (!line.trim()) continue;
		let mm;
		if ((mm = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/))) {
			const [, key, raw] = mm;
			listKey = raw === '' ? key : null;
			fm[key] = raw === '' ? [] : scalar(raw, path);
		} else if (listKey && (mm = line.match(/^\s+-\s+([\w-]+):\s*(.*)$/))) {
			fm[listKey].push({ [mm[1]]: scalar(mm[2], path) });
		} else if (listKey && fm[listKey].length && (mm = line.match(/^\s{3,}([\w-]+):\s*(.*)$/))) {
			fm[listKey].at(-1)[mm[1]] = scalar(mm[2], path);
		} else {
			throw new Error(`${path}: unsupported frontmatter line: ${line}`);
		}
	}
	if (typeof fm.type !== 'string' || typeof fm.title !== 'string') throw new Error(`${path}: frontmatter needs type and title`);
	return { frontmatter: fm, body: text.slice(m[0].length).replace(/^\n+/, '') };
}

function scalar(raw, path) {
	const s = raw.trim();
	if (s.startsWith('[') && s.endsWith(']')) return splitFlow(s.slice(1, -1)).map((v) => scalar(v, path));
	if (s.startsWith('{') && s.endsWith('}')) {
		return Object.fromEntries(
			splitFlow(s.slice(1, -1)).map((pair) => {
				const i = pair.indexOf(':');
				if (i < 0) throw new Error(`${path}: bad flow map entry: ${pair}`);
				return [pair.slice(0, i).trim(), scalar(pair.slice(i + 1), path)];
			}),
		);
	}
	if (/^".*"$/.test(s)) return JSON.parse(s);
	if (/^'.*'$/.test(s)) return s.slice(1, -1).replaceAll("''", "'");
	if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
	if (s === 'true' || s === 'false') return s === 'true';
	return s;
}

function splitFlow(s) {
	return s.trim() === '' ? [] : s.split(',').map((v) => v.trim());
}
