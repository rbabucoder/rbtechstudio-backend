import { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { budgetOptions, countryOptions, serviceOptions } from "../validation/enquiry.js";

export const adminRouter = Router();
// Enquiries hold customers' contact details: admins only.
adminRouter.use(authenticate, requireRole("admin"));

const SOURCES = ["hero", "contact", "popup"];
const STATUSES = ["new", "contacted", "closed"];
const SORT_COLUMNS = ["created_at", "name", "email", "service", "status", "source", "country", "budget"];
const EXPORT_LIMIT = 50_000;

/* ------------------------------------------------------------------ */
/* Filters (shared by list + export)                                   */
/* ------------------------------------------------------------------ */

const optionalEnum = (values) =>
  z
    .enum(values)
    .optional()
    .or(z.literal("").transform(() => undefined));

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .or(z.literal("").transform(() => undefined));

const filterSchema = z.object({
  q: z.string().trim().max(200).optional(),
  source: optionalEnum(SOURCES),
  status: optionalEnum(STATUSES),
  service: optionalEnum(serviceOptions),
  country: optionalEnum(countryOptions),
  budget: optionalEnum([...budgetOptions, "none"]),
  hasPhone: optionalEnum(["yes", "no"]),
  from: date,
  to: date,
  /** Browser timezone offset in minutes (Date#getTimezoneOffset), so dates match the admin's day. */
  tz: z.coerce.number().int().min(-840).max(840).default(0),
  sort: z.enum(SORT_COLUMNS).default("created_at"),
  order: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
});

/** Local calendar date at 00:00 in the admin's timezone → UTC "YYYY-MM-DD HH:MM:SS". */
function localDayStartUtc(day, tzOffsetMinutes, addDays = 0) {
  const [y, m, d] = day.split("-").map(Number);
  const utcMs = Date.UTC(y, m - 1, d + addDays) + tzOffsetMinutes * 60_000;
  return new Date(utcMs).toISOString().slice(0, 19).replace("T", " ");
}

const escapeLike = (value) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Builds a parameterised WHERE clause; values are never concatenated into SQL. */
function buildWhere(f) {
  const clauses = [];
  const params = [];

  if (f.q) {
    const like = `%${escapeLike(f.q)}%`;
    clauses.push("(name LIKE ? OR email LIKE ? OR phone LIKE ? OR message LIKE ?)");
    params.push(like, like, like, like);
  }
  for (const key of ["source", "status", "service", "country"]) {
    if (f[key]) {
      clauses.push(`${key} = ?`);
      params.push(f[key]);
    }
  }
  if (f.budget === "none") clauses.push("budget IS NULL");
  else if (f.budget) {
    clauses.push("budget = ?");
    params.push(f.budget);
  }
  if (f.hasPhone === "yes") clauses.push("phone IS NOT NULL");
  if (f.hasPhone === "no") clauses.push("phone IS NULL");
  if (f.from) {
    clauses.push("created_at >= ?");
    params.push(localDayStartUtc(f.from, f.tz));
  }
  if (f.to) {
    clauses.push("created_at < ?"); // `to` is inclusive: everything before the next day
    params.push(localDayStartUtc(f.to, f.tz, 1));
  }

  return { sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "", params };
}

function parseFilters(req, res) {
  const parsed = filterSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ ok: false, error: "Invalid filters", fields: z.flattenError(parsed.error).fieldErrors });
    return null;
  }
  return parsed.data;
}

const COLUMNS =
  "id, source, name, email, phone, country, service, budget, message, status, created_at";

/* ------------------------------------------------------------------ */
/* GET /api/admin/enquiries: filtered, sorted, paginated list         */
/* ------------------------------------------------------------------ */

adminRouter.get("/enquiries", async (req, res) => {
  const f = parseFilters(req, res);
  if (!f) return;

  const where = buildWhere(f);
  // Sort column comes from a whitelist, so it is safe to place in the SQL.
  const orderBy = `ORDER BY ${f.sort} ${f.order === "asc" ? "ASC" : "DESC"}, id DESC`;
  const offset = (f.page - 1) * f.pageSize;

  const [[rows], [[{ total }]], [bySource], [byStatus]] = await Promise.all([
    pool.query(`SELECT ${COLUMNS} FROM enquiries ${where.sql} ${orderBy} LIMIT ? OFFSET ?`, [
      ...where.params,
      f.pageSize,
      offset,
    ]),
    pool.query(`SELECT COUNT(*) AS total FROM enquiries ${where.sql}`, where.params),
    pool.query("SELECT source AS k, COUNT(*) AS n FROM enquiries GROUP BY source"),
    pool.query("SELECT status AS k, COUNT(*) AS n FROM enquiries GROUP BY status"),
  ]);

  const toMap = (list) => Object.fromEntries(list.map(({ k, n }) => [k, Number(n)]));

  res.json({
    ok: true,
    items: rows,
    total: Number(total),
    page: f.page,
    pageSize: f.pageSize,
    summary: {
      all: Object.values(toMap(bySource)).reduce((a, b) => a + b, 0),
      bySource: toMap(bySource),
      byStatus: toMap(byStatus),
    },
  });
});

/* ------------------------------------------------------------------ */
/* GET /api/admin/enquiries/export: CSV of everything that matches    */
/* ------------------------------------------------------------------ */

const csvCell = (value) => {
  if (value === null || value === undefined) return "";
  let text = value instanceof Date ? value.toISOString() : String(value);
  // Stop spreadsheet apps from running cell values as formulas (CSV injection).
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

adminRouter.get("/enquiries/export", async (req, res) => {
  const f = parseFilters(req, res);
  if (!f) return;

  const where = buildWhere(f);
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM enquiries ${where.sql} ORDER BY ${f.sort} ${f.order === "asc" ? "ASC" : "DESC"}, id DESC LIMIT ?`,
    [...where.params, EXPORT_LIMIT],
  );

  const header = ["ID", "Date (UTC)", "Form", "Name", "Email", "Phone", "Country", "Service", "Budget", "Message", "Status"];
  const lines = rows.map((r) =>
    [r.id, r.created_at, r.source, r.name, r.email, r.phone, r.country, r.service, r.budget, r.message, r.status]
      .map(csvCell)
      .join(","),
  );

  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="enquiries-${stamp}.csv"`);
  // BOM so Excel opens ₹ and other non-ASCII characters correctly.
  res.send(`﻿${[header.join(","), ...lines].join("\r\n")}\r\n`);
});

/* ------------------------------------------------------------------ */
/* PATCH /api/admin/enquiries/:id: change status                      */
/* DELETE /api/admin/enquiries/:id                                     */
/* ------------------------------------------------------------------ */

const idSchema = z.coerce.number().int().positive();

adminRouter.patch("/enquiries/:id", async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const body = z.object({ status: z.enum(STATUSES) }).safeParse(req.body);
  if (!id.success || !body.success) {
    return res.status(400).json({ ok: false, error: "Invalid id or status" });
  }

  const [result] = await pool.execute("UPDATE enquiries SET status = ? WHERE id = ?", [
    body.data.status,
    id.data,
  ]);
  if (!result.affectedRows) return res.status(404).json({ ok: false, error: "Enquiry not found" });
  res.json({ ok: true });
});

adminRouter.delete("/enquiries/:id", async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ ok: false, error: "Invalid id" });

  const [result] = await pool.execute("DELETE FROM enquiries WHERE id = ?", [id.data]);
  if (!result.affectedRows) return res.status(404).json({ ok: false, error: "Enquiry not found" });
  res.json({ ok: true });
});
