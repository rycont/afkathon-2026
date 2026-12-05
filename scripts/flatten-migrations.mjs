#!/usr/bin/env node
// Drizzle Kit v1 writes each migration to drizzle/<timestamp>_<name>/migration.sql,
// but `wrangler d1 migrations apply` only reads flat *.sql files from migrations_dir.
// This copies every migration to drizzle/d1/<timestamp>_<name>.sql.
// Idempotent: unchanged files are left alone, and stale files are removed.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = resolve(root, process.argv[2] ?? 'drizzle');
const targetDir = resolve(root, process.argv[3] ?? join('drizzle', 'd1'));

if (!existsSync(sourceDir)) {
	console.error(`[flatten-migrations] ${sourceDir} does not exist. Run drizzle-kit generate first.`);
	process.exit(1);
}

const migrations = readdirSync(sourceDir, { withFileTypes: true })
	.filter((entry) => entry.isDirectory() && existsSync(join(sourceDir, entry.name, 'migration.sql')))
	.map((entry) => entry.name)
	.sort();

mkdirSync(targetDir, { recursive: true });

const expected = new Set();
let written = 0;
for (const name of migrations) {
	const fileName = `${name}.sql`;
	expected.add(fileName);
	const sql = readFileSync(join(sourceDir, name, 'migration.sql'), 'utf8');
	const target = join(targetDir, fileName);
	if (existsSync(target) && readFileSync(target, 'utf8') === sql) continue;
	writeFileSync(target, sql);
	written += 1;
}

let removed = 0;
for (const entry of readdirSync(targetDir)) {
	if (entry.endsWith('.sql') && !expected.has(entry)) {
		rmSync(join(targetDir, entry));
		removed += 1;
	}
}

console.log(
	`[flatten-migrations] ${migrations.length} migration(s) in ${targetDir} (${written} written, ${removed} removed)`,
);
for (const name of migrations) console.log(`  - ${name}.sql`);
