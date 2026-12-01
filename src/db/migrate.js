/** Creates the tables. Safe to run more than once (`npm run db:migrate`). */
import { readFile } from "node:fs/promises";
import { pool } from "./pool.js";

const sql = await readFile(new URL("./schema.sql", import.meta.url), "utf8");

const statements = sql
  .split(";")
  .map((statement) => statement.replace(/^\s*--.*$/gm, "").trim())
  .filter(Boolean);

try {
  for (const statement of statements) await pool.query(statement);
  console.log(`Migration complete (${statements.length} statement(s)).`);
} catch (error) {
  console.error("Migration failed:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
