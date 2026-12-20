/**
 * Creates the tables from schema.sql. Every statement is safe to re-run.
 * - Runs automatically when the server starts (hosting has no shell).
 * - Can also be run by hand: `npm run db:migrate`.
 */
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { pool } from "./pool.js";

export async function migrate() {
  const sql = await readFile(new URL("./schema.sql", import.meta.url), "utf8");

  const statements = sql
    .split(";")
    .map((statement) => statement.replace(/^\s*--.*$/gm, "").trim())
    .filter(Boolean);

  for (const statement of statements) await pool.query(statement);
  await addMissingColumns();
  return statements.length;
}

/**
 * Columns added to a table after it was first created. CREATE TABLE IF NOT
 * EXISTS skips tables that already exist, so these are added one by one.
 * (Checked through information_schema: MySQL has no ADD COLUMN IF NOT EXISTS.)
 */
const ADDED_COLUMNS = [
  ["posts", "cover_image_id", "INT UNSIGNED NULL AFTER accent"],
  ["posts", "cover_alt", "VARCHAR(200) NOT NULL DEFAULT '' AFTER cover_image_id"],
  ["posts", "seo_title", "VARCHAR(120) NOT NULL DEFAULT '' AFTER cover_alt"],
  ["posts", "seo_description", "VARCHAR(200) NOT NULL DEFAULT '' AFTER seo_title"],
  ["posts", "noindex", "TINYINT(1) NOT NULL DEFAULT 0 AFTER seo_description"],
  ["posts", "nofollow", "TINYINT(1) NOT NULL DEFAULT 0 AFTER noindex"],
  ["posts", "focus_keyword", "VARCHAR(100) NOT NULL DEFAULT '' AFTER nofollow"],
  ["posts", "seo_keywords", "TEXT NULL AFTER focus_keyword"],
  ["posts", "og_title", "VARCHAR(120) NOT NULL DEFAULT '' AFTER seo_keywords"],
  ["posts", "og_description", "VARCHAR(200) NOT NULL DEFAULT '' AFTER og_title"],
  ["posts", "canonical_url", "VARCHAR(300) NOT NULL DEFAULT '' AFTER og_description"],
  ["posts", "faq", "MEDIUMTEXT NULL AFTER canonical_url"],
  ["page_seo", "faq", "MEDIUMTEXT NULL AFTER nofollow"],
];

async function addMissingColumns() {
  const [rows] = await pool.query(
    "SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()",
  );
  const existing = new Set(rows.map(({ t, c }) => `${t}.${c}`));

  // Names come from the list above, never from input.
  for (const [table, column, definition] of ADDED_COLUMNS) {
    if (!existing.has(`${table}.${column}`)) {
      await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
    }
  }
}

// Run directly: `node src/db/migrate.js`.
// Promise chain instead of top-level await: server.js imports this file, and
// Hostinger loads the server with require(), which rejects top-level await.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  migrate()
    .then((count) => console.log(`Migration complete (${count} statement(s)).`))
    .catch((error) => {
      console.error("Migration failed:", error.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
