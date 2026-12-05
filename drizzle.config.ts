import { defineConfig } from 'drizzle-kit';

// `drizzle-kit generate` writes drizzle/<timestamp>_<name>/migration.sql.
// scripts/flatten-migrations.mjs copies those into drizzle/d1/*.sql, which is
// the directory `wrangler d1 migrations apply` reads (wrangler.jsonc migrations_dir).
export default defineConfig({
	dialect: 'sqlite',
	schema: './src/db/schema.ts',
	out: './drizzle',
});
