import { Router } from "express";
import { pool } from "../db/pool.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { revalidateWebsite } from "../revalidate.js";
import { pagePathSchema, pageSeoSchema } from "../validation/page-seo.js";
import { invalid } from "./auth.js";
import { mediaPath } from "./media.js";

/*
 * SEO settings for the website's fixed pages. The website reads them all at
 * once (GET /api/page-seo) and merges them over its built-in copy.
 */

const SELECT = `
  SELECT s.path, s.seo_title, s.seo_description, s.focus_keyword, s.seo_keywords, s.og_title, s.og_description,
         s.og_image_id, s.og_image_alt, m.width AS og_width, m.height AS og_height,
         s.canonical_url, s.noindex, s.nofollow, s.faq, s.updated_at, u.name AS updated_by_name
    FROM page_seo s
    LEFT JOIN media m ON m.id = s.og_image_id
    LEFT JOIN users u ON u.id = s.updated_by`;

const toSettings = (row) => ({
  path: row.path,
  seoTitle: row.seo_title,
  seoDescription: row.seo_description,
  focusKeyword: row.focus_keyword,
  keywords: row.seo_keywords ? JSON.parse(row.seo_keywords) : [],
  ogTitle: row.og_title,
  ogDescription: row.og_description,
  // Image deleted from the database: fall back to the default share image.
  ogImage:
    row.og_image_id && row.og_width
      ? { id: row.og_image_id, url: mediaPath(row.og_image_id), width: row.og_width, height: row.og_height }
      : null,
  ogImageAlt: row.og_image_alt,
  canonicalUrl: row.canonical_url,
  noindex: Boolean(row.noindex),
  nofollow: Boolean(row.nofollow),
  faq: row.faq ? JSON.parse(row.faq) : [],
  updated_at: row.updated_at,
  updated_by_name: row.updated_by_name,
});

const listAll = async () => {
  const [rows] = await pool.query(`${SELECT} ORDER BY s.path`);
  return rows.map(toSettings);
};

/* Public: GET /api/page-seo (the website, at build time and on refresh) */
export const publicPageSeoRouter = Router();

publicPageSeoRouter.get("/", async (_req, res) => {
  const items = (await listAll()).map(({ updated_by_name: _who, ...item }) => item);
  res.json({ ok: true, items });
});

/* Dashboard: /api/admin/page-seo (admins and editors) */
export const adminPageSeoRouter = Router();
adminPageSeoRouter.use(authenticate, requireRole("admin", "editor"));

adminPageSeoRouter.get("/", async (_req, res) => {
  res.json({ ok: true, items: await listAll() });
});

/** Saves one page's settings (creates the row the first time). */
adminPageSeoRouter.put("/", async (req, res) => {
  const parsed = pageSeoSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);
  const s = parsed.data;

  if (s.ogImageId) {
    const [[found]] = await pool.execute("SELECT id FROM media WHERE id = ?", [s.ogImageId]);
    if (!found) {
      return res.status(422).json({
        ok: false,
        error: "The share image was not found. Upload it again.",
        fields: { ogImageId: ["The share image was not found. Upload it again."] },
      });
    }
  }

  const values = [
    s.seoTitle, s.seoDescription, s.focusKeyword, JSON.stringify(s.keywords), s.ogTitle, s.ogDescription,
    s.ogImageId, s.ogImageAlt, s.canonicalUrl, s.noindex ? 1 : 0, s.nofollow ? 1 : 0, JSON.stringify(s.faq), req.user.id,
  ];
  await pool.execute(
    `INSERT INTO page_seo (path, seo_title, seo_description, focus_keyword, seo_keywords, og_title, og_description,
                           og_image_id, og_image_alt, canonical_url, noindex, nofollow, faq, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE seo_title = ?, seo_description = ?, focus_keyword = ?, seo_keywords = ?, og_title = ?,
       og_description = ?, og_image_id = ?, og_image_alt = ?, canonical_url = ?, noindex = ?, nofollow = ?, faq = ?, updated_by = ?`,
    [s.path, ...values, ...values],
  );

  const [[row]] = await pool.execute(`${SELECT} WHERE s.path = ?`, [s.path]);
  res.json({ ok: true, page: toSettings(row) });
  revalidateWebsite();
});

/** Back to the built-in copy: DELETE /api/admin/page-seo?path=/pricing */
adminPageSeoRouter.delete("/", async (req, res) => {
  const path = pagePathSchema.safeParse(req.query.path);
  if (!path.success) return res.status(400).json({ ok: false, error: "Invalid page address" });
  await pool.execute("DELETE FROM page_seo WHERE path = ?", [path.data]);
  res.json({ ok: true });
  revalidateWebsite();
});
