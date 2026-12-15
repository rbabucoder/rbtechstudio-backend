import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "../auth/password.js";
import { createSession, deleteSession, deleteUserSessions } from "../auth/sessions.js";
import { pool } from "../db/pool.js";
import { authenticate } from "../middleware/auth.js";
import { changePasswordSchema, loginSchema, updateProfileSchema } from "../validation/user.js";

export const authRouter = Router();

/** Wrong passwords: 10 attempts per IP per 15 minutes, to stop guessing. */
const failedLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { ok: false, error: "Too many failed attempts. Try again in 15 minutes." },
});

export const invalid = (res, error) =>
  res.status(422).json({
    ok: false,
    error: "Please check the highlighted fields.",
    fields: z.flattenError(error).fieldErrors,
  });

const publicUser = ({ id, name, email, role }) => ({ id, name, email, role });

/* POST /api/auth/login: email + password → session token */
authRouter.post("/login", failedLoginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);
  const { email, password } = parsed.data;

  const [[user]] = await pool.execute(
    "SELECT id, name, email, role, password_hash, is_active FROM users WHERE email = ?",
    [email],
  );
  const valid = user ? await verifyPassword(password, user.password_hash) : await verifyAgainstDummy(password);

  if (!valid) return res.status(401).json({ ok: false, error: "Wrong email or password." });
  // Only said after a correct password, so it does not reveal which emails exist.
  if (!user.is_active) return res.status(403).json({ ok: false, error: "This account has been disabled." });

  const session = await createSession(user.id, req);
  await pool.execute("UPDATE users SET last_login_at = NOW() WHERE id = ?", [user.id]);

  res.json({ ok: true, token: session.token, expiresAt: session.expiresAt, user: publicUser(user) });
});

/* POST /api/auth/logout */
authRouter.post("/logout", authenticate, async (req, res) => {
  await deleteSession(req.token);
  res.json({ ok: true });
});

/* GET /api/auth/me: who is logged in (also checks the session is still valid) */
authRouter.get("/me", authenticate, (req, res) => {
  res.json({ ok: true, user: publicUser(req.user) });
});

/* PATCH /api/auth/me: change own name */
authRouter.patch("/me", authenticate, async (req, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);

  await pool.execute("UPDATE users SET name = ? WHERE id = ?", [parsed.data.name, req.user.id]);
  res.json({ ok: true, user: publicUser({ ...req.user, name: parsed.data.name }) });
});

/* POST /api/auth/password: change own password, log out other devices */
authRouter.post("/password", failedLoginLimiter, authenticate, async (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);

  const [[row]] = await pool.execute("SELECT password_hash FROM users WHERE id = ?", [req.user.id]);
  if (!row || !(await verifyPassword(parsed.data.currentPassword, row.password_hash))) {
    return res.status(422).json({
      ok: false,
      error: "Current password is wrong.",
      fields: { currentPassword: ["Current password is wrong."] },
    });
  }

  await pool.execute("UPDATE users SET password_hash = ? WHERE id = ?", [
    await hashPassword(parsed.data.newPassword),
    req.user.id,
  ]);
  await deleteUserSessions(req.user.id, req.token);
  res.json({ ok: true });
});
