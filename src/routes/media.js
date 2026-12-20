import express, { Router } from "express";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { authenticate, requireRole } from "../middleware/auth.js";

/*
 * Images (blog covers). The dashboard resizes each image in the browser
 * before uploading it, so uploads stay small (MAX_BYTES).
 */
export const MAX_BYTES = 1_000_000;

/** First bytes of each allowed format: the declared type must match the file. */
const SIGNATURES = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/webp": (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
};

export const mediaPath = (id) => `/api/media/${id}`;

/* ------------------------------------------------------------------ */
/* Public: GET /api/media/:id                                          */
/* ------------------------------------------------------------------ */

export const publicMediaRouter = Router();

publicMediaRouter.get("/:id", async (req, res) => {
  const id = z.coerce.number().int().positive().safeParse(req.params.id);
  if (!id.success) return res.status(404).json({ ok: false, error: "Not found" });

  const [[row]] = await pool.execute("SELECT mime, data FROM media WHERE id = ?", [id.data]);
  if (!row) return res.status(404).json({ ok: false, error: "Not found" });

  res.set({
    "Content-Type": row.mime,
    // An id always points to the same bytes (a new image gets a new id).
    "Cache-Control": "public, max-age=31536000, immutable",
    // The website runs on another domain; helmet's default would block it.
    "Cross-Origin-Resource-Policy": "cross-origin",
  });
  res.send(row.data);
});

/* ------------------------------------------------------------------ */
/* Dashboard: POST /api/admin/media (admins and editors)               */
/* ------------------------------------------------------------------ */

export const adminMediaRouter = Router();
adminMediaRouter.use(authenticate, requireRole("admin", "editor"));

const dimension = z.coerce.number().int().min(1).max(10_000);

adminMediaRouter.post(
  "/",
  express.raw({ type: Object.keys(SIGNATURES), limit: MAX_BYTES }),
  async (req, res) => {
    const mime = req.get("content-type")?.split(";")[0].trim();
    const data = req.body;

    if (!Buffer.isBuffer(data) || !data.length || !SIGNATURES[mime]) {
      return res.status(415).json({ ok: false, error: "Upload a JPG, PNG or WebP image." });
    }
    if (!SIGNATURES[mime](data)) {
      return res.status(415).json({ ok: false, error: "This file is not a valid image." });
    }

    const width = dimension.safeParse(req.get("x-image-width"));
    const height = dimension.safeParse(req.get("x-image-height"));
    if (!width.success || !height.success) {
      return res.status(400).json({ ok: false, error: "Missing image size." });
    }

    const [result] = await pool.execute(
      "INSERT INTO media (mime, width, height, size, data, created_by) VALUES (?, ?, ?, ?, ?, ?)",
      [mime, width.data, height.data, data.length, data, req.user.id],
    );
    res.status(201).json({
      ok: true,
      image: { id: result.insertId, url: mediaPath(result.insertId), width: width.data, height: height.data },
    });
  },
);

/**
 * Deletes images that no post or page uses: replaced covers and uploads from posts
 * that were never saved. Runs only when the server starts (not on every
 * save), so a cached page that still shows a just-replaced cover keeps
 * working; the one-day age keeps uploads for a post still being written.
 */
export async function deleteUnusedMedia() {
  await pool.query(
    `DELETE FROM media
      WHERE created_at < NOW() - INTERVAL 1 DAY
        AND id NOT IN (SELECT cover_image_id FROM posts WHERE cover_image_id IS NOT NULL)
        AND id NOT IN (SELECT og_image_id FROM page_seo WHERE og_image_id IS NOT NULL)`,
  );
}
