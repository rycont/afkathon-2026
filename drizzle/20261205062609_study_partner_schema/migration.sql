CREATE TABLE `concepts` (
	`path` text PRIMARY KEY,
	`course_id` integer NOT NULL,
	`title` text NOT NULL,
	`frontmatter` text NOT NULL,
	`body` text NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_concepts_course_id_courses_id_fk` FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `courses` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`slug` text NOT NULL UNIQUE,
	`title` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `feedback` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`note_id` integer NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`message` text NOT NULL,
	`slide_index` integer,
	`timestamp_s` real,
	`evidence_quote` text,
	`evidence` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_feedback_note_id_notes_id_fk` FOREIGN KEY (`note_id`) REFERENCES `notes`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `lectures` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`course_id` integer NOT NULL,
	`week` integer NOT NULL,
	`title` text NOT NULL,
	`slides_path` text NOT NULL,
	`audio_path` text,
	`duration_s` real,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_lectures_course_id_courses_id_fk` FOREIGN KEY (`course_id`) REFERENCES `courses`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `notes` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`lecture_id` integer NOT NULL,
	`content` text NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_notes_lecture_id_lectures_id_fk` FOREIGN KEY (`lecture_id`) REFERENCES `lectures`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `quizzes` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`lecture_id` integer NOT NULL,
	`question` text NOT NULL,
	`choices` text NOT NULL,
	`answer` integer NOT NULL,
	`explanation` text,
	`evidence` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_quizzes_lecture_id_lectures_id_fk` FOREIGN KEY (`lecture_id`) REFERENCES `lectures`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `slides` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`lecture_id` integer NOT NULL,
	`slide_index` integer NOT NULL,
	`title` text NOT NULL,
	`image_path` text,
	`key_concepts` text DEFAULT '[]' NOT NULL,
	`preview_questions` text DEFAULT '[]' NOT NULL,
	CONSTRAINT `fk_slides_lecture_id_lectures_id_fk` FOREIGN KEY (`lecture_id`) REFERENCES `lectures`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `transcript_chunks` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`lecture_id` integer NOT NULL,
	`chunk_index` integer NOT NULL,
	`start_s` real NOT NULL,
	`end_s` real NOT NULL,
	`text` text NOT NULL,
	`slide_index` integer,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_transcript_chunks_lecture_id_lectures_id_fk` FOREIGN KEY (`lecture_id`) REFERENCES `lectures`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `concepts_course_idx` ON `concepts` (`course_id`);--> statement-breakpoint
CREATE INDEX `feedback_note_idx` ON `feedback` (`note_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `lectures_course_week_uq` ON `lectures` (`course_id`,`week`);--> statement-breakpoint
CREATE INDEX `notes_lecture_idx` ON `notes` (`lecture_id`);--> statement-breakpoint
CREATE INDEX `quizzes_lecture_idx` ON `quizzes` (`lecture_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `slides_lecture_index_uq` ON `slides` (`lecture_id`,`slide_index`);--> statement-breakpoint
CREATE UNIQUE INDEX `transcript_chunks_lecture_chunk_uq` ON `transcript_chunks` (`lecture_id`,`chunk_index`);