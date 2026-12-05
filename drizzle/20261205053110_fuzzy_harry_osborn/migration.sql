CREATE TABLE `ideas` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`title` text NOT NULL,
	`notes` text,
	`created_at` integer NOT NULL
);
