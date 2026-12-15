import { createHash, randomBytes } from "node:crypto";
import { config } from "../config.js";
import { pool } from "../db/pool.js";

/*
 * The browser keeps a random token and sends it as `Authorization: Bearer`.
 * Only its SHA-256 is stored, so the sessions table alone cannot log anyone in.
 * (A cookie would not work here: the API and the website are on different
 * domains, and browsers block those third-party cookies.)
 */
const hashToken = (token) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId, req) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + config.sessionTtlDays * 86_400_000);

  await pool.execute(
    "INSERT INTO sessions (id, user_id, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?)",
    [hashToken(token), userId, expiresAt, req.ip ?? null, (req.get("user-agent") || "").slice(0, 255) || null],
  );
  // Housekeeping: drop expired sessions while we are here.
  pool.execute("DELETE FROM sessions WHERE expires_at < NOW()").catch(() => {});

  return { token, expiresAt };
}

/** The logged-in user for a token, or null when it is unknown, expired or the account is disabled. */
export async function findSessionUser(token) {
  const [rows] = await pool.execute(
    `SELECT u.id, u.name, u.email, u.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.expires_at > NOW() AND u.is_active = 1`,
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function deleteSession(token) {
  await pool.execute("DELETE FROM sessions WHERE id = ?", [hashToken(token)]);
}

/** Logs a user out everywhere, optionally keeping the current session. */
export async function deleteUserSessions(userId, exceptToken = null) {
  if (exceptToken) {
    await pool.execute("DELETE FROM sessions WHERE user_id = ? AND id <> ?", [userId, hashToken(exceptToken)]);
  } else {
    await pool.execute("DELETE FROM sessions WHERE user_id = ?", [userId]);
  }
}
