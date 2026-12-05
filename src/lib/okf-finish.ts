import type { Evidence } from '../db/schema';
import week01Chunks from '../data/sample/week01.chunks.json';
import week01Quiz from '../data/sample/week01.quiz.json';
import week01Wiki from '../data/sample/week01.wiki-update.json';
import week02Chunks from '../data/sample/week02.chunks.json';
import week02Quiz from '../data/sample/week02.quiz.json';
import week02Wiki from '../data/sample/week02.wiki-update.json';
import week02Connections from '../data/sample/week02.connections.json';
import {
	isConceptPath, isOkfDocumentPath, mergeOkfChange, parseOkf, type OkfChange, type OkfDocument, type OkfFile,
} from './okf';
import { neutralizeMarkdownLinks } from './okf-links';

export const demoCourse = 'os';

const snapshots = import.meta.glob<string>('../data/sample/wiki/**/*.md', {
	eager: true,
	query: '?raw',
	import: 'default',
});

function snapshotFiles(bundle: string): OkfFile[] {
	const root = `../data/sample/wiki/${bundle}/`;
	return Object.entries(snapshots).flatMap(([filename, content]) =>
		filename.startsWith(root) ? [{ path: filename.slice(root.length), content }] : [],
	);
}

export function sampleOkfFiles(week: number): OkfFile[] {
	return snapshotFiles(`after-week0${week}`);
}

/**
 * The fixed wiki a sample finish merges into: before week 1 only the entries prepared from the
 * lecture slides exist, and week 2 builds on the after-week01 wiki. The judge bot repeats the
 * sample flow on one shared database, so the sample result must never depend on D1.
 */
export function sampleBaseline(week: number): Map<string, OkfDocument> {
	const files = snapshotFiles(week === 1 ? 'before-week01' : 'after-week01');
	return new Map(files.filter(({ path }) => isOkfDocumentPath(path)).map((file) => [file.path, parseOkf(file)]));
}

export function sampleChanges(
	baseline: Map<string, OkfDocument>,
	updates: { document: OkfDocument; evidence: Evidence[] }[],
): FinishResult['changes'] {
	return updates.map(({ document, evidence }) => {
		const { merged, action } = mergeOkfChange(baseline.get(document.path), document);
		return { path: document.path, title: String(merged.frontmatter.title ?? document.path), action, evidence };
	});
}

export function finishFixtures(week: number) {
	const chunks = (week === 1 ? week01Chunks : week02Chunks).chunks;
	const wiki = week === 1 ? week01Wiki : week02Wiki;
	const quiz = week === 1 ? week01Quiz : week02Quiz;
	const files = new Map(sampleOkfFiles(week).map((file) => [file.path, file]));

	return {
		chunks,
		evidenceByPath: new Map(wiki.changes.map(({ path, evidence }) => [path, evidence])),
		fallback: {
			questions: quiz.questions,
			concepts: wiki.changes.map(({ path }) => parseOkf(files.get(path)!)),
		},
	};
}

export function nextWeekPreview(week: number, savedPaths: Iterable<string>) {
	if (week !== 1) return null;
	// The course wiki overlays D1 rows on the bundled week 1 entries.
	const available = new Set([...sampleOkfFiles(1).map(({ path }) => path), ...savedPaths]);
	return {
		message: week01Wiki.nextWeekPreview.message,
		connections: week02Connections.connections.map(({ from, to, message, evidence }) => ({
			from: { ...from, linked: available.has(from.path) },
			to: { ...to, linked: available.has(to.path) },
			message,
			evidence,
		})),
	};
}

export type QuizQuestion = {
	question: string;
	choices: string[];
	answer: number;
	explanation: string;
	evidence: Evidence[];
};

export type FinishResult = {
	saved: boolean;
	summary: string;
	changes: {
		path: string;
		title: string;
		action: OkfChange;
		evidence: Evidence[];
	}[];
	questions: QuizQuestion[];
	preview: ReturnType<typeof nextWeekPreview>;
};

type ConceptUpdate = {
	path: string;
	title: string;
	definition: string;
	related: { path: string; title: string }[];
	evidence: Evidence[];
};

export type GeneratedFinish = {
	summary: string;
	overviewEvidence: Evidence[];
	concepts: ConceptUpdate[];
	questions: QuizQuestion[];
};

const string = { type: 'STRING' };
const integer = { type: 'INTEGER' };
const object = (properties: Record<string, unknown>) => ({
	type: 'OBJECT', properties, required: Object.keys(properties),
});
const array = (items: unknown, minItems: number, maxItems: number) => ({
	type: 'ARRAY', items, minItems, maxItems,
});
const evidenceSchema = array(object({ slide: integer, t: string, quote: string }), 1, 3);
const linkSchema = { path: string, title: string };

export const finishSchema = object({
	summary: string,
	overviewEvidence: evidenceSchema,
	concepts: array(object({
		...linkSchema,
		definition: string,
		related: array(object(linkSchema), 0, 5),
		evidence: evidenceSchema,
	}), 1, 12),
	questions: array(object({
		question: string,
		choices: array(string, 4, 4),
		answer: integer,
		explanation: string,
		evidence: evidenceSchema,
	}), 3, 3),
});

type Transcript = { slide: number | null; t: string; text: string }[];

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
	return typeof value === 'string' && !!value.trim();
}

export function validateFinish(value: unknown, transcript: Transcript): value is GeneratedFinish {
	function hasEvidence(items: unknown): boolean {
		return Array.isArray(items) && items.length > 0 && items.length <= 3 && items.every((item) => {
			if (!isRecord(item) || !hasText(item.quote) || item.week !== undefined || item.slide === null) return false;
			const quote = item.quote;
			return transcript.some(({ slide, t, text }) => slide === item.slide && t === item.t && text.includes(quote));
		});
	}

	function validLink(link: unknown): link is { path: string; title: string } {
		return isRecord(link) && hasText(link.title) && typeof link.path === 'string' && isConceptPath(link.path);
	}

	if (!isRecord(value) || !hasText(value.summary) || !hasEvidence(value.overviewEvidence)) return false;
	const { concepts, questions } = value;
	if (!Array.isArray(concepts) || !concepts.length || concepts.length > 12 || !Array.isArray(questions) ||
		questions.length !== 3) return false;

	return concepts.every((concept) =>
		isRecord(concept) && hasText(concept.definition) && hasEvidence(concept.evidence) &&
		Array.isArray(concept.related) && concept.related.length <= 5 && concept.related.every(validLink) &&
		validLink(concept),
	) && new Set(concepts.map((concept) => concept.path)).size === concepts.length &&
		questions.every((quiz) =>
			isRecord(quiz) && hasText(quiz.question) && hasText(quiz.explanation) && hasEvidence(quiz.evidence) &&
			Array.isArray(quiz.choices) && quiz.choices.length === 4 && quiz.choices.every(hasText) &&
			new Set(quiz.choices).size === 4 && typeof quiz.answer === 'number' &&
			Number.isInteger(quiz.answer) && quiz.answer >= 0 && quiz.answer < quiz.choices.length,
		) && new Set(questions.map((quiz) => quiz.question)).size === questions.length;
}

export function timestamp(seconds: number): string {
	return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

export function timestampSeconds(t: string): number {
	const [minutes, seconds] = t.split(':').map(Number);
	return minutes * 60 + seconds;
}

export function generatedDocuments(
	week: number,
	title: string,
	output: GeneratedFinish,
	knownDocuments: Map<string, OkfDocument>,
): { document: OkfDocument; evidence: Evidence[] }[] {
	const paths = new Set([...knownDocuments.keys(), ...output.concepts.map(({ path }) => path)]);
	const generated = { by: 'ai_study_partner/gemini', at: new Date().toISOString() };
	const lecturePath = `course/lectures/week${String(week).padStart(2, '0')}.md`;

	function makeDocument(update: ConceptUpdate) {
		const { path, title, evidence, related } = update;
		const definition = neutralizeMarkdownLinks(update.definition);
		const isLecture = path === lecturePath;
		const sources = [...new Map(evidence.map(({ slide, t }) => {
			const id = `w${week}-slide${slide}-t${timestampSeconds(t!)}`;
			return [id, {
				id,
				resource: `/lecture/${week}#slide-${slide}`,
				title: `${week}주차 슬라이드 ${slide} · ${t}`,
			}];
		})).values()];
		const citations = sources.map(({ id }) => `[^${id}]`).join('');
		const notes = sources.map(({ id, title }) => `[^${id}]: ${title}`).join('\n');
		const links = related.filter((item) => item.path !== path && paths.has(item.path))
			.map((item) => `- [${item.title.replace(/[\[\]\r\n]/g, ' ')}](/${item.path})`).join('\n');
		const weeks = knownDocuments.get(path)?.frontmatter.weeks;
		const reappears = Array.isArray(weeks) && weeks.some((previous) => typeof previous === 'number' && previous < week);
		const heading = isLecture ? '요약' : reappears ? `${week}주차에 다시 등장` : '정의';
		const body = `\n## ${heading}\n\n${definition}${citations}\n\n${links ? `### 관련 개념\n\n${links}\n\n` : ''}${notes}\n`;

		return {
			document: {
				path,
				frontmatter: {
					type: isLecture ? 'Lecture' : 'Concept',
					title,
					description: definition.replace(/\s+/g, ' '),
					tags: ['운영체제', `${week}주차`],
					...(isLecture ? { week } : { weeks: [week] }),
					sources,
					generated,
				},
				body,
			},
			evidence,
		};
	}

	return [
		...output.concepts.map(makeDocument),
		makeDocument({
			path: lecturePath,
			title: `${week}주차 · ${title}`,
			definition: output.summary,
			related: output.concepts,
			evidence: output.overviewEvidence,
		}),
	];
}
