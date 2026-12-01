import mysql from "mysql2/promise";
import { config } from "../config.js";

/**
 * One shared connection pool for the whole app.
 * Connections are reused (no TCP/auth handshake per request) and
 * `pool.execute()` uses server-side prepared statements, which are cached
 * per connection: fast and safe from SQL injection.
 */
export const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  connectionLimit: config.db.poolSize,
  waitForConnections: true,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10_000,
  charset: "utf8mb4",
  timezone: "Z",
});

// TIMESTAMP columns are converted to the *session* time zone. Pin every
// connection to UTC so it matches `timezone: "Z"` above, whatever the MySQL
// server's own zone is (XAMPP uses local time, which shifted dates by 5:30).
pool.pool.on("connection", (connection) => {
  connection.query("SET time_zone = '+00:00'");
});
