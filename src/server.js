import { app } from "./app.js";
import { config } from "./config.js";
import { migrate } from "./db/migrate.js";
import { pool } from "./db/pool.js";

// Make sure the tables exist. A database problem is logged but does not stop
// the server, so /health can report it instead of the app crash-looping.
try {
  await migrate();
  console.log("Database schema is up to date.");
} catch (error) {
  console.error("Database migration failed:", error.message);
}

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
