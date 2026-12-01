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
  return statements.length;
}

// Run directly: `node src/db/migrate.js`
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const count = await migrate();
    console.log(`Migration complete (${count} statement(s)).`);
  } catch (error) {
    console.error("Migration failed:", error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
