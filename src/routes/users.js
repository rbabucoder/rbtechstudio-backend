import { Router } from "express";
import { z } from "zod";
import { hashPassword } from "../auth/password.js";
import { deleteUserSessions } from "../auth/sessions.js";
import { pool } from "../db/pool.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { createUserSchema, updateUserSchema } from "../validation/user.js";
import { invalid } from "./auth.js";

/** /api/admin/users: admins manage who can log in. */
export const usersRouter = Router();
usersRouter.use(authenticate, requireRole("admin"));

const COLUMNS = "id, name, email, role, is_active, last_login_at, created_at";
const idSchema = z.coerce.number().int().positive();

const toUser = (row) => ({ ...row, is_active: Boolean(row.is_active) });

const emailTaken = (res) =>
  res.status(409).json({
    ok: false,
    error: "A user with this email already exists.",
    fields: { email: ["A user with this email already exists."] },
  });

usersRouter.get("/", async (_req, res) => {
  const [rows] = await pool.query(`SELECT ${COLUMNS} FROM users ORDER BY created_at ASC, id ASC`);
  res.json({ ok: true, items: rows.map(toUser) });
});

usersRouter.post("/", async (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);
  const { name, email, password, role } = parsed.data;

  try {
    const [result] = await pool.execute(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)",
      [name, email, await hashPassword(password), role],
    );
    const [[row]] = await pool.execute(`SELECT ${COLUMNS} FROM users WHERE id = ?`, [result.insertId]);
    res.status(201).json({ ok: true, user: toUser(row) });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") return emailTaken(res);
    throw error;
  }
});

usersRouter.patch("/:id", async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ ok: false, error: "Invalid id" });
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);
  const changes = parsed.data;

  // Admins change their own name and password on the Account page. Blocking
  // self-demotion and self-disabling also means at least one admin always remains.
  if (id.data === req.user.id && (changes.role !== undefined || changes.isActive !== undefined)) {
    return res.status(400).json({ ok: false, error: "You cannot change your own role or disable yourself." });
  }

  const sets = [];
  const params = [];
  if (changes.name !== undefined) sets.push("name = ?"), params.push(changes.name);
  if (changes.email !== undefined) sets.push("email = ?"), params.push(changes.email);
  if (changes.role !== undefined) sets.push("role = ?"), params.push(changes.role);
  if (changes.isActive !== undefined) sets.push("is_active = ?"), params.push(changes.isActive ? 1 : 0);
  if (changes.password !== undefined) sets.push("password_hash = ?"), params.push(await hashPassword(changes.password));
  if (!sets.length) return res.status(400).json({ ok: false, error: "Nothing to change" });

  try {
    const [result] = await pool.execute(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`, [...params, id.data]);
    if (!result.affectedRows) return res.status(404).json({ ok: false, error: "User not found" });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") return emailTaken(res);
    throw error;
  }

  // A new password or a disabled account ends that user's sessions everywhere.
  if (changes.password !== undefined || changes.isActive === false) {
    await deleteUserSessions(id.data, id.data === req.user.id ? req.token : null);
  }

  const [[row]] = await pool.execute(`SELECT ${COLUMNS} FROM users WHERE id = ?`, [id.data]);
  res.json({ ok: true, user: toUser(row) });
});

usersRouter.delete("/:id", async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ ok: false, error: "Invalid id" });
  if (id.data === req.user.id) {
    return res.status(400).json({ ok: false, error: "You cannot delete your own account." });
  }

  // Sessions go with the user (ON DELETE CASCADE); their posts stay.
  const [result] = await pool.execute("DELETE FROM users WHERE id = ?", [id.data]);
  if (!result.affectedRows) return res.status(404).json({ ok: false, error: "User not found" });
  res.json({ ok: true });
});
