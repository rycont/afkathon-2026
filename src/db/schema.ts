import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const ideas = sqliteTable('ideas', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	title: text('title').notNull(),
	notes: text('notes'),
	createdAt: integer('created_at')
		.notNull()
		.$defaultFn(() => Date.now()),
});

export type Idea = typeof ideas.$inferSelect;
export type NewIdea = typeof ideas.$inferInsert;
