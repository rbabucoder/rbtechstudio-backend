import { app } from "./app.js";
import { config } from "./config.js";
import { migrate } from "./db/migrate.js";
import { pool } from "./db/pool.js";
import { seed } from "./db/seed.js";
import { verifyMail } from "./mail.js";

/*
 * No top-level `await` in this file or anything it imports: Hostinger's
 * LiteSpeed runner loads the entry file with require(), which cannot load
 * an ES module graph that uses top-level await.
 */

// Make sure the tables exist, then add the first admin and the starter blog
// posts. Runs in the background: a database problem is logged but never
// stops the server, so /health can report it instead.
migrate()
  .then(() => console.log("Database schema is up to date."))
  .then(seed)
  .catch((error) => console.error("Database setup failed:", error.message));

verifyMail();

const server = app.listen(config.port, () => {
  console.log(`API listening on port ${config.port}`);
});

// Reuse client connections between requests.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

async function shutdown(signal) {
  console.log(`${signal} received, shutting down...`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
