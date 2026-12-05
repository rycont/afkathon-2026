import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const now = () => Date.now();

/** Evidence attached to every AI output: slide number + transcript timestamp + quote (see src/data/sample). */
export type Evidence = {
	/** Week of the lecture the evidence points at; omitted = same lecture. */
	week?: number;
	slide: number;
	/** "mm:ss" transcript timestamp; omitted when the evidence is slide text only. */
	t?: string;
	quote?: string;
};

// ---- Legacy demo table from #5/#6. Removed once the idea board (#6, #7) is replaced. ----
export const ideas = sqliteTable('ideas', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	title: text('title').notNull(),
	notes: text('notes'),
	createdAt: integer('created_at').notNull().$defaultFn(now),
});

export type Idea = typeof ideas.$inferSelect;
export type NewIdea = typeof ideas.$inferInsert;

// ---- AI Study Partner (AGENTS.md › Product) ----

export const courses = sqliteTable('courses', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	slug: text('slug').notNull().unique(),
	title: text('title').notNull(),
	createdAt: integer('created_at').notNull().$defaultFn(now),
});

export const lectures = sqliteTable(
	'lectures',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		courseId: integer('course_id')
			.notNull()
			.references(() => courses.id, { onDelete: 'cascade' }),
		week: integer('week').notNull(),
		title: text('title').notNull(),
		/** Public path of the lecture material, e.g. /sample/week01/ (slides are slide-NN.svg inside). */
		slidesPath: text('slides_path').notNull(),
		/** Public path of the lecture audio, if any. */
		audioPath: text('audio_path'),
		durationS: real('duration_s'),
		createdAt: integer('created_at').notNull().$defaultFn(now),
	},
	(t) => [uniqueIndex('lectures_course_week_uq').on(t.courseId, t.week)],
);

export const slides = sqliteTable(
	'slides',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		lectureId: integer('lecture_id')
			.notNull()
			.references(() => lectures.id, { onDelete: 'cascade' }),
		/** 1-based slide number. */
		index: integer('slide_index').notNull(),
		title: text('title').notNull(),
		imagePath: text('image_path'),
		keyConcepts: text('key_concepts', { mode: 'json' }).$type<string[]>().notNull().default([]),
		previewQuestions: text('preview_questions', { mode: 'json' }).$type<string[]>().notNull().default([]),
	},
	(t) => [uniqueIndex('slides_lecture_index_uq').on(t.lectureId, t.index)],
);

export const transcriptChunks = sqliteTable(
	'transcript_chunks',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		lectureId: integer('lecture_id')
			.notNull()
			.references(() => lectures.id, { onDelete: 'cascade' }),
		/** Order of the 30 s chunk (2 s overlap); chunks are merged by this index. */
		chunkIndex: integer('chunk_index').notNull(),
		startS: real('start_s').notNull(),
		endS: real('end_s').notNull(),
		text: text('text').notNull(),
		/** Slide the chunk is mostly about (1-based). */
		slideIndex: integer('slide_index'),
		createdAt: integer('created_at').notNull().$defaultFn(now),
	},
	(t) => [uniqueIndex('transcript_chunks_lecture_chunk_uq').on(t.lectureId, t.chunkIndex)],
);

export const notes = sqliteTable(
	'notes',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		lectureId: integer('lecture_id')
			.notNull()
			.references(() => lectures.id, { onDelete: 'cascade' }),
		content: text('content').notNull(),
		createdAt: integer('created_at').notNull().$defaultFn(now),
	},
	(t) => [index('notes_lecture_idx').on(t.lectureId)],
);

export const feedbackKinds = ['missed', 'misconception', 'connection'] as const;
export type FeedbackKind = (typeof feedbackKinds)[number];

export const feedback = sqliteTable(
	'feedback',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		noteId: integer('note_id')
			.notNull()
			.references(() => notes.id, { onDelete: 'cascade' }),
		kind: text('kind', { enum: feedbackKinds }).notNull(),
		title: text('title').notNull(),
		message: text('message').notNull(),
		/** Primary evidence: slide number, transcript time in seconds, and the quoted words. */
		slideIndex: integer('slide_index'),
		timestampS: real('timestamp_s'),
		evidenceQuote: text('evidence_quote'),
		/** All evidence, including links to other weeks. */
		evidence: text('evidence', { mode: 'json' }).$type<Evidence[]>().notNull().default([]),
		createdAt: integer('created_at').notNull().$defaultFn(now),
	},
	(t) => [index('feedback_note_idx').on(t.noteId)],
);

export const concepts = sqliteTable(
	'concepts',
	{
		/** OKF concept ID = bundle-relative file path, e.g. course/concepts/context-switch.md */
		path: text('path').primaryKey(),
		courseId: integer('course_id')
			.notNull()
			.references(() => courses.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		/** Parsed OKF YAML frontmatter (type is required by the spec). */
		frontmatter: text('frontmatter', { mode: 'json' })
			.$type<{ type: string } & Record<string, unknown>>()
			.notNull(),
		/** Markdown body after the frontmatter. */
		body: text('body').notNull(),
		updatedAt: integer('updated_at').notNull().$defaultFn(now),
	},
	(t) => [index('concepts_course_idx').on(t.courseId)],
);

export const quizzes = sqliteTable(
	'quizzes',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		lectureId: integer('lecture_id')
			.notNull()
			.references(() => lectures.id, { onDelete: 'cascade' }),
		question: text('question').notNull(),
		choices: text('choices', { mode: 'json' }).$type<string[]>().notNull(),
		/** 0-based index into choices. */
		answer: integer('answer').notNull(),
		explanation: text('explanation'),
		evidence: text('evidence', { mode: 'json' }).$type<Evidence[]>().notNull().default([]),
		createdAt: integer('created_at').notNull().$defaultFn(now),
	},
	(t) => [index('quizzes_lecture_idx').on(t.lectureId)],
);

export type Course = typeof courses.$inferSelect;
export type Lecture = typeof lectures.$inferSelect;
export type Slide = typeof slides.$inferSelect;
export type TranscriptChunk = typeof transcriptChunks.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type NewNote = typeof notes.$inferInsert;
export type Feedback = typeof feedback.$inferSelect;
export type NewFeedback = typeof feedback.$inferInsert;
export type Concept = typeof concepts.$inferSelect;
export type Quiz = typeof quizzes.$inferSelect;
