// Builds the sample lecture assets from src/data/sample/weekNN.lecture.json + weekNN.timings.json and
// validates every cached AI response against the real slides and transcript.
//
// Outputs:
//   public/sample/weekNN/slide-NN.svg      slide images
//   public/sample/weekNN/transcript.md     the spoken script with timestamps
//   src/data/sample/weekNN.chunks.json     cached "listen together" result (30 s chunks, 2 s overlap)
//
// Validation (exit 1 on any problem):
//   every { slide, t, quote } evidence in src/data/sample/*.json must point at an existing slide, a timestamp
//   inside a sentence spoken on that slide, and a quote that appears in that sentence (or on the slide).
//
// Usage: node scripts/sample/build-sample.mjs
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const dataDir = join(root, 'src/data/sample');
const publicDir = join(root, 'public/sample');
const CHUNK = 30;
const OVERLAP = 2;

// Normalize BOM and CRLF (git autocrlf on Windows checkouts) before parsing.
const readText = (p) => readFileSync(p, 'utf8').replace(/^﻿/, '').replace(/\r\n/g, '\n');
const readJson = (p) => JSON.parse(readText(p));
const pad = (n) => String(n).padStart(2, '0');
export const fmt = (sec) => `${pad(Math.floor(sec / 60))}:${pad(Math.floor(sec % 60))}`;
const parseT = (t) => {
	const [m, s] = t.split(':').map(Number);
	return m * 60 + s;
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function wrap(text, max) {
	const words = text.split(' ');
	const lines = [];
	let line = '';
	for (const w of words) {
		if (line && (line + ' ' + w).length > max) {
			lines.push(line);
			line = w;
		} else line = line ? `${line} ${w}` : w;
	}
	if (line) lines.push(line);
	return lines;
}

function slideSvg(lecture, slide) {
	const font = "Pretendard, 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
	const isCover = slide.n === 1;
	let y = isCover ? 330 : 250;
	const body = [];
	for (const b of slide.bullets) {
		const lines = wrap(b, 46);
		body.push(`<circle cx="104" cy="${y - 10}" r="7" fill="#2563eb"/>`);
		lines.forEach((l, i) => {
			body.push(`<text x="128" y="${y + i * 40}" font-size="30" fill="#1f2937">${esc(l)}</text>`);
		});
		y += lines.length * 40 + 30;
	}
	const titleY = isCover ? 230 : 150;
	const titleSize = isCover ? 56 : 46;
	return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720" font-family="${font}">
<title>${esc(`${lecture.course} ${lecture.week}주차 슬라이드 ${slide.n}: ${slide.title}`)}</title>
<rect width="1280" height="720" fill="#ffffff"/>
<rect width="1280" height="16" fill="#2563eb"/>
<text x="80" y="${titleY}" font-size="${titleSize}" font-weight="700" fill="#111827">${esc(slide.title)}</text>
<rect x="80" y="${titleY + 28}" width="120" height="6" rx="3" fill="#93c5fd"/>
${body.join('\n')}
<text x="80" y="680" font-size="22" fill="#6b7280">${esc(`${lecture.course} · ${lecture.week}주차 ${lecture.title}`)}</text>
<text x="1200" y="680" font-size="22" fill="#6b7280" text-anchor="end">${slide.n} / ${lecture.slides.length}</text>
</svg>
`;
}

function buildChunks(timings) {
	const chunks = [];
	for (let index = 0, start = 0; start < timings.duration; index++, start += CHUNK - OVERLAP) {
		const end = Math.min(start + CHUNK, timings.duration);
		const segments = timings.sentences
			.filter((s) => s.start < end && s.end > start)
			.map((s) => ({ id: s.id, slide: s.slide, start: s.start, end: s.end, t: fmt(s.start), text: s.text }));
		const bySlide = {};
		for (const seg of segments) {
			bySlide[seg.slide] = (bySlide[seg.slide] ?? 0) + Math.min(seg.end, end) - Math.max(seg.start, start);
		}
		const slide = Number(Object.entries(bySlide).sort((a, b) => b[1] - a[1])[0][0]);
		chunks.push({
			index,
			start: Math.round(start * 1000) / 1000,
			end: Math.round(end * 1000) / 1000,
			range: `${fmt(start)}–${fmt(end)}`,
			slide,
			slides: Object.keys(bySlide).map(Number),
			text: segments.map((s) => s.text).join(' '),
			segments,
		});
		if (end >= timings.duration) break;
	}
	return chunks;
}

const weeks = {};
for (const file of readdirSync(dataDir).filter((f) => /^week\d\d\.lecture\.json$/.test(f))) {
	const lecture = readJson(join(dataDir, file));
	const ww = pad(lecture.week);
	const timings = readJson(join(dataDir, `week${ww}.timings.json`));
	weeks[lecture.week] = { lecture, timings };

	const outDir = join(publicDir, `week${ww}`);
	mkdirSync(outDir, { recursive: true });
	for (const slide of lecture.slides) {
		writeFileSync(join(outDir, `slide-${pad(slide.n)}.svg`), slideSvg(lecture, slide));
	}

	const transcript = [
		`# ${lecture.course} ${lecture.week}주차 · ${lecture.title} — 강의 대본`,
		'',
		`음성: [lecture.mp3](lecture.mp3) (${fmt(timings.duration)}, ${timings.voice} TTS)`,
		'',
		...lecture.slides.flatMap((slide) => [
			`## 슬라이드 ${slide.n}. ${slide.title}`,
			'',
			...timings.sentences.filter((s) => s.slide === slide.n).map((s) => `- [${fmt(s.start)}] ${s.text}`),
			'',
		]),
	].join('\n');
	writeFileSync(join(outDir, 'transcript.md'), transcript);

	const chunks = buildChunks(timings);
	writeFileSync(
		join(dataDir, `week${ww}.chunks.json`),
		JSON.stringify(
			{
				week: lecture.week,
				audio: `/sample/week${ww}/lecture.mp3`,
				duration: timings.duration,
				chunkSeconds: CHUNK,
				overlapSeconds: OVERLAP,
				chunks,
			},
			null,
			2,
		) + '\n',
	);
	console.log(`week ${ww}: ${lecture.slides.length} slides, ${fmt(timings.duration)} audio, ${chunks.length} chunks`);
}

// ---- Validate evidence in every cached response ----
const problems = [];
let checked = 0;
function checkEvidence(ev, where, defaultWeek) {
	const week = ev.week ?? defaultWeek;
	const w = weeks[week];
	if (!w) return problems.push(`${where}: unknown week ${week}`);
	const slide = w.lecture.slides.find((s) => s.n === ev.slide);
	if (!slide) return problems.push(`${where}: week ${week} has no slide ${ev.slide}`);
	checked++;
	if (ev.t) {
		const sec = parseT(ev.t);
		// A whole-second timestamp can touch two sentences (end of one, start of the next).
		const candidates = w.timings.sentences.filter((s) => s.slide === ev.slide && sec >= Math.floor(s.start) && sec <= s.end);
		if (!candidates.length) return problems.push(`${where}: ${ev.t} is not inside a sentence on week ${week} slide ${ev.slide}`);
		if (ev.quote && !candidates.some((s) => s.text.includes(ev.quote))) {
			problems.push(`${where}: quote "${ev.quote}" not in sentence at ${ev.t}: "${candidates.map((s) => s.text).join(' / ')}"`);
		}
	} else if (ev.quote) {
		const onSlide = [slide.title, ...slide.bullets].some((b) => b.includes(ev.quote));
		if (!onSlide) problems.push(`${where}: quote "${ev.quote}" not on week ${week} slide ${ev.slide}`);
	}
}
function walk(node, where, defaultWeek) {
	if (Array.isArray(node)) return node.forEach((n, i) => walk(n, `${where}[${i}]`, defaultWeek));
	if (node && typeof node === 'object') {
		if ('slide' in node && ('t' in node || 'quote' in node) && !('segments' in node)) checkEvidence(node, where, defaultWeek);
		for (const [k, v] of Object.entries(node)) if (k !== 'segments') walk(v, `${where}.${k}`, defaultWeek);
	}
}
for (const file of readdirSync(dataDir).filter((f) => f.endsWith('.json') && !/lecture|timings|chunks/.test(f))) {
	const json = readJson(join(dataDir, file));
	walk(json, file, json.week);
	// Every bundle path a cached response mentions must exist.
	if (json.bundle) {
		for (const c of json.changes ?? []) {
			if (!existsSync(join(root, json.bundle, c.path))) problems.push(`${file}: ${c.path} missing in ${json.bundle}`);
		}
	}
	for (const c of json.connections && Array.isArray(json.connections) ? json.connections : []) {
		const bundle = join(dataDir, 'wiki/after-week02');
		for (const end of [c.from, c.to]) if (!existsSync(join(bundle, end.path))) problems.push(`${file}: ${end.path} missing`);
	}
}

// ---- Validate the OKF wiki bundles (OKF v0.2 §4, §8, §9 + our evidence footnotes) ----
let concepts = 0;
let footnotes = 0;
const listMd = (dir) =>
	readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listMd(join(dir, e.name)) : e.name.endsWith('.md') ? [join(dir, e.name)] : []));
for (const bundleName of readdirSync(join(dataDir, 'wiki'))) {
	const bundle = join(dataDir, 'wiki', bundleName);
	for (const file of listMd(bundle)) {
		const rel = file.slice(bundle.length + 1).replace(/\\/g, '/');
		const text = readText(file);
		const name = rel.split('/').pop();
		if (name === 'log.md') {
			if (!/^# /.test(text) || /^---/.test(text)) problems.push(`${bundleName}/${rel}: log.md must start with a heading`);
			for (const d of text.matchAll(/^## (.+)$/gm)) if (!/^\d{4}-\d{2}-\d{2}$/.test(d[1])) problems.push(`${bundleName}/${rel}: bad date heading ${d[1]}`);
			continue;
		}
		if (name === 'index.md') {
			if (/^---/.test(text) && rel !== 'index.md') problems.push(`${bundleName}/${rel}: only the root index.md may have frontmatter`);
			continue;
		}
		concepts++;
		const fm = text.match(/^---\n([\s\S]*?)\n---\n/);
		if (!fm) {
			problems.push(`${bundleName}/${rel}: missing frontmatter`);
			continue;
		}
		if (!/^type: \S/m.test(fm[1])) problems.push(`${bundleName}/${rel}: missing type`);
		// Bundle-relative links must resolve.
		for (const l of text.matchAll(/\]\((\/course\/[^)]+)\)/g)) {
			if (!existsSync(join(bundle, l[1]))) problems.push(`${bundleName}/${rel}: broken link ${l[1]}`);
		}
		// Footnotes like "[^w1-t46]: 1주차 강의 00:46, 슬라이드 5" must match the transcript.
		for (const f of text.matchAll(/^\[\^[^\]]+\]: (\d)주차 강의 (\d\d:\d\d), 슬라이드 (\d+)$/gm)) {
			footnotes++;
			checkEvidence({ week: Number(f[1]), slide: Number(f[3]), t: f[2] }, `${bundleName}/${rel}`, Number(f[1]));
		}
		for (const f of text.matchAll(/\[\^([^\]]+)\](?!:)/g)) {
			if (!new RegExp(`^\\[\\^${f[1]}\\]:`, 'm').test(text)) problems.push(`${bundleName}/${rel}: footnote ${f[1]} has no definition`);
		}
	}
}
// Merging never deletes: every line of a week-1 concept must survive in the week-2 bundle.
for (const file of listMd(join(dataDir, 'wiki/after-week01/course/concepts'))) {
	const later = file.replace('after-week01', 'after-week02');
	const after = existsSync(later) ? readText(later).split('\n') : [];
	for (const line of readText(file).split('\n')) {
		if (/^(tags|weeks|generated):/.test(line)) continue;
		if (!after.includes(line)) problems.push(`after-week02: lost line from ${file.split(/[\\/]/).pop()}: ${line}`);
	}
}
console.log(`okf check: ${concepts} concept documents, ${footnotes} transcript footnotes`);

if (problems.length) {
	console.error(`Evidence check failed (${problems.length}):\n- ${problems.join('\n- ')}`);
	process.exit(1);
}
console.log(`evidence check: ${checked} references OK`);
