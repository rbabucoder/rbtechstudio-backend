import { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { revalidateWebsite } from "../revalidate.js";
import { POST_STATUSES, postSchema } from "../validation/post.js";
import { invalid } from "./auth.js";
import { mediaPath } from "./media.js";

/** Full post with its cover image's size; add WHERE / ORDER BY after it. */
const SELECT_POST = `
  SELECT p.id, p.slug, p.title, p.excerpt, p.category, p.tags, p.service, p.accent, p.author, p.body, p.status,
         DATE_FORMAT(p.published_on, '%Y-%m-%d') AS date, p.created_at, p.updated_at,
         p.cover_image_id, p.cover_alt, m.width AS cover_width, m.height AS cover_height,
         p.seo_title, p.seo_description, p.noindex, p.nofollow, p.focus_keyword, p.seo_keywords,
         p.og_title, p.og_description, p.canonical_url, p.faq
    FROM posts p
    LEFT JOIN media m ON m.id = p.cover_image_id`;

/** Database row → API shape (tags/body/keywords/faq are stored as JSON text). */
const toPost = ({
  cover_image_id, cover_alt, cover_width, cover_height, seo_title, seo_description, noindex, nofollow,
  focus_keyword, seo_keywords, og_title, og_description, canonical_url, faq, ...row
}) => ({
  ...row,
  tags: JSON.parse(row.tags),
  ...(row.body !== undefined ? { body: JSON.parse(row.body) } : {}),
  // Image deleted from the database: fall back to the colour cover.
  coverImage:
    cover_image_id && cover_width
      ? { id: cover_image_id, url: mediaPath(cover_image_id), width: cover_width, height: cover_height }
      : null,
  coverAlt: cover_alt,
  seoTitle: seo_title,
  seoDescription: seo_description,
  noindex: Boolean(noindex),
  nofollow: Boolean(nofollow),
  focusKeyword: focus_keyword,
  keywords: seo_keywords ? JSON.parse(seo_keywords) : [],
  ogTitle: og_title,
  ogDescription: og_description,
  canonicalUrl: canonical_url,
  faq: faq ? JSON.parse(faq) : [],
});

/* ------------------------------------------------------------------ */
/* Public: GET /api/posts, GET /api/posts/:slug (published only)      */
/* ------------------------------------------------------------------ */

export const publicPostsRouter = Router();

publicPostsRouter.get("/", async (_req, res) => {
  const [rows] = await pool.query(
    `${SELECT_POST} WHERE p.status = 'published' ORDER BY p.published_on DESC, p.id DESC`,
  );
  res.json({ ok: true, items: rows.map(toPost) });
});

publicPostsRouter.get("/:slug", async (req, res) => {
  const [[row]] = await pool.execute(`${SELECT_POST} WHERE p.slug = ? AND p.status = 'published'`, [
    String(req.params.slug).slice(0, 120),
  ]);
  if (!row) return res.status(404).json({ ok: false, error: "Post not found" });
  res.json({ ok: true, post: toPost(row) });
});

/* ------------------------------------------------------------------ */
/* Dashboard: /api/admin/posts (admins and editors)                   */
/* ------------------------------------------------------------------ */

export const adminPostsRouter = Router();
adminPostsRouter.use(authenticate, requireRole("admin", "editor"));

const idSchema = z.coerce.number().int().positive();

const listSchema = z.object({
  q: z.string().trim().max(200).optional(),
  status: z.enum(POST_STATUSES).optional().or(z.literal("").transform(() => undefined)),
});

const slugTaken = (res) =>
  res.status(409).json({
    ok: false,
    error: "Another post already uses this slug.",
    fields: { slug: ["Another post already uses this slug."] },
  });

const findPost = async (id) => {
  const [[row]] = await pool.execute(`${SELECT_POST} WHERE p.id = ?`, [id]);
  return row ? toPost(row) : null;
};

/** The chosen cover must be an uploaded image. */
async function coverMissing(res, coverImageId) {
  if (!coverImageId) return false;
  const [[found]] = await pool.execute("SELECT id FROM media WHERE id = ?", [coverImageId]);
  if (found) return false;
  res.status(422).json({
    ok: false,
    error: "The cover image was not found. Upload it again.",
    fields: { coverImageId: ["The cover image was not found. Upload it again."] },
  });
  return true;
}

adminPostsRouter.get("/", async (req, res) => {
  const parsed = listSchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ ok: false, error: "Invalid filters" });
  const { q, status } = parsed.data;

  const clauses = [];
  const params = [];
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    clauses.push("(p.title LIKE ? OR p.slug LIKE ?)");
    params.push(like, like);
  }
  if (status) clauses.push("p.status = ?"), params.push(status);

  const [rows] = await pool.query(
    `SELECT p.id, p.slug, p.title, p.excerpt, p.category, p.tags, p.status, p.author, p.noindex, p.focus_keyword,
            p.cover_image_id IS NOT NULL AS has_cover,
            DATE_FORMAT(p.published_on, '%Y-%m-%d') AS date, p.updated_at, u.name AS updated_by_name
       FROM posts p
       LEFT JOIN users u ON u.id = p.updated_by
       ${clauses.length ? `WHERE ${clauses.join(" AND ")}` : ""}
      ORDER BY p.published_on DESC, p.id DESC`,
    params,
  );
  res.json({
    ok: true,
    items: rows.map(({ has_cover, noindex, focus_keyword, ...row }) => ({
      ...row,
      focusKeyword: focus_keyword,
      tags: JSON.parse(row.tags),
      hasCover: Boolean(has_cover),
      noindex: Boolean(noindex),
    })),
  });
});

adminPostsRouter.get("/:id", async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ ok: false, error: "Invalid id" });

  const post = await findPost(id.data);
  if (!post) return res.status(404).json({ ok: false, error: "Post not found" });
  res.json({ ok: true, post });
});

const COLUMNS = [
  "slug", "title", "excerpt", "category", "tags", "service", "accent", "author", "body", "status", "published_on",
  "cover_image_id", "cover_alt", "seo_title", "seo_description", "noindex",
  "nofollow", "focus_keyword", "seo_keywords", "og_title", "og_description", "canonical_url", "faq",
];

const values = (p) => [
  p.slug,
  p.title,
  p.excerpt,
  p.category,
  JSON.stringify(p.tags),
  p.service,
  p.accent,
  p.author,
  JSON.stringify(p.body),
  p.status,
  p.date,
  p.coverImageId,
  p.coverAlt,
  p.seoTitle,
  p.seoDescription,
  p.noindex ? 1 : 0,
  p.nofollow ? 1 : 0,
  p.focusKeyword,
  JSON.stringify(p.keywords),
  p.ogTitle,
  p.ogDescription,
  p.canonicalUrl,
  JSON.stringify(p.faq),
];

adminPostsRouter.post("/", async (req, res) => {
  const parsed = postSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);
  if (await coverMissing(res, parsed.data.coverImageId)) return;

  let insertId;
  try {
    [{ insertId }] = await pool.execute(
      `INSERT INTO posts (${COLUMNS.join(", ")}, created_by, updated_by)
       VALUES (${COLUMNS.map(() => "?").join(", ")}, ?, ?)`,
      [...values(parsed.data), req.user.id, req.user.id],
    );
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") return slugTaken(res);
    throw error;
  }

  res.status(201).json({ ok: true, post: await findPost(insertId) });
  if (parsed.data.status === "published") revalidateWebsite();
});

adminPostsRouter.put("/:id", async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ ok: false, error: "Invalid id" });
  const parsed = postSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error);

  const [[before]] = await pool.execute("SELECT status FROM posts WHERE id = ?", [id.data]);
  if (!before) return res.status(404).json({ ok: false, error: "Post not found" });
  if (await coverMissing(res, parsed.data.coverImageId)) return;

  try {
    await pool.execute(
      `UPDATE posts SET ${COLUMNS.map((c) => `${c} = ?`).join(", ")}, updated_by = ? WHERE id = ?`,
      [...values(parsed.data), req.user.id, id.data],
    );
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") return slugTaken(res);
    throw error;
  }

  res.json({ ok: true, post: await findPost(id.data) });
  // Drafts are not on the website, so editing one needs no refresh there.
  if (before.status === "published" || parsed.data.status === "published") revalidateWebsite();
});

adminPostsRouter.delete("/:id", async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return res.status(400).json({ ok: false, error: "Invalid id" });

  const [[before]] = await pool.execute("SELECT status FROM posts WHERE id = ?", [id.data]);
  if (!before) return res.status(404).json({ ok: false, error: "Post not found" });

  // Its cover image is removed by the unused-image cleanup on the next server start.
  await pool.execute("DELETE FROM posts WHERE id = ?", [id.data]);
  res.json({ ok: true });
  if (before.status === "published") revalidateWebsite();
});
