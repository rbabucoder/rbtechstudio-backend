/**
 * New articles shipped with the code, added to the posts table once each.
 *
 * seed/new-posts.json holds full posts (the dashboard's API shape, checked
 * with the same postSchema) plus optional `linksFrom`: per existing post slug,
 * links to add pointing to the new article (same rules as internal-links.js).
 * A flag per slug means a post deleted in the dashboard never comes back, and
 * a slug that already exists is left untouched. An optional `cover` (a file in
 * seed/ with its width and height) becomes the post's cover image, once.
 */
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { postSchema } from "../validation/post.js";
import { addLinksToBody } from "./internal-links.js";

/** app_flags.name holds 64 characters: longer names (long slugs) are hashed. */
const flagName = (name) => (name.length <= 64 ? name : `h:${createHash("sha1").update(name).digest("hex")}`);

export async function addNewPosts(pool) {
  const posts = JSON.parse(await readFile(new URL("./seed/new-posts.json", import.meta.url), "utf8"));
  let changed = false;

  for (const { linksFrom = {}, cover, revision = 1, ...raw } of posts) {
    if (cover && (await addCover(pool, raw.slug, cover, raw.coverAlt ?? ""))) changed = true;

    const parsed = postSchema.safeParse(raw);
    if (!parsed.success) {
      console.error(`New post "${raw.slug}" is invalid, skipped:`, parsed.error.issues);
      continue;
    }
    const p = parsed.data;
    const revisionFlag = flagName(`post_revision:${p.slug}:${revision}`);

    const flag = flagName(`post_added:${raw.slug}`);
    const [[done]] = await pool.execute("SELECT 1 AS yes FROM app_flags WHERE name = ?", [flag]);
    if (done) {
      if (revision > 1 && (await applyRevision(pool, p, revision, revisionFlag))) changed = true;
      continue;
    }

    const [{ affectedRows }] = await pool.execute(
      `INSERT IGNORE INTO posts (slug, title, excerpt, category, tags, service, accent, author, body, status, published_on,
                                 cover_alt, seo_title, seo_description, noindex, nofollow, focus_keyword, seo_keywords,
                                 og_title, og_description, canonical_url, faq)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        p.slug, p.title, p.excerpt, p.category, JSON.stringify(p.tags), p.service, p.accent, p.author,
        JSON.stringify(p.body), p.status, p.date, p.coverAlt, p.seoTitle, p.seoDescription, p.noindex ? 1 : 0,
        p.nofollow ? 1 : 0, p.focusKeyword, JSON.stringify(p.keywords), p.ogTitle, p.ogDescription,
        p.canonicalUrl, JSON.stringify(p.faq),
      ],
    );
    if (affectedRows) {
      changed = true;
      console.log(`Added new blog post "${p.slug}".`);
    }

    for (const [slug, rules] of Object.entries(linksFrom)) {
      const [[row]] = await pool.execute("SELECT id, body FROM posts WHERE slug = ?", [slug]);
      if (!row) continue;
      const { body, added } = addLinksToBody(JSON.parse(row.body), rules);
      if (!added) continue;
      await pool.execute("UPDATE posts SET body = ? WHERE id = ?", [JSON.stringify(body), row.id]);
      changed = true;
      console.log(`Internal links: ${added} added to "${slug}" for "${p.slug}".`);
    }

    await pool.execute("INSERT IGNORE INTO app_flags (name) VALUES (?)", [flag]);
    // Added with this text already: nothing to revise later.
    await pool.execute("INSERT IGNORE INTO app_flags (name) VALUES (?)", [revisionFlag]);
    // The post exists now: give it its cover on this same start.
    if (cover && (await addCover(pool, p.slug, cover, p.coverAlt))) changed = true;
  }
  return changed;
}

/**
 * A post already added gets corrected text when its `revision` number goes up:
 * title, summary, article, FAQ and search fields are replaced once per number
 * (cover, status, date and author are kept). It overwrites edits made in the
 * dashboard to those fields, so raise `revision` only for a fresh correction.
 */
async function applyRevision(pool, p, revision, revisionFlag) {
  const [[done]] = await pool.execute("SELECT 1 AS yes FROM app_flags WHERE name = ?", [revisionFlag]);
  if (done) return false;

  const [{ affectedRows }] = await pool.execute(
    `UPDATE posts SET title = ?, excerpt = ?, tags = ?, body = ?, seo_title = ?, seo_description = ?,
                      focus_keyword = ?, seo_keywords = ?, og_title = ?, og_description = ?, faq = ?
      WHERE slug = ?`,
    [
      p.title, p.excerpt, JSON.stringify(p.tags), JSON.stringify(p.body), p.seoTitle, p.seoDescription,
      p.focusKeyword, JSON.stringify(p.keywords), p.ogTitle, p.ogDescription, JSON.stringify(p.faq), p.slug,
    ],
  );
  await pool.execute("INSERT IGNORE INTO app_flags (name) VALUES (?)", [revisionFlag]);
  if (affectedRows) console.log(`Updated blog post "${p.slug}" to revision ${revision}.`);
  return affectedRows > 0;
}

const MIME = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };

/**
 * Stores the post's cover image (a file in seed/, e.g. covers/x.webp) in the
 * media table and sets it on the post, once. Skipped when the post does not
 * exist yet or already has a cover chosen in the dashboard.
 */
async function addCover(pool, slug, { file, width, height }, alt) {
  const flag = flagName(`post_cover:${slug}`);
  const [[done]] = await pool.execute("SELECT 1 AS yes FROM app_flags WHERE name = ?", [flag]);
  if (done) return false;

  const [[post]] = await pool.execute("SELECT id, cover_image_id FROM posts WHERE slug = ?", [slug]);
  if (!post) return false;

  if (!post.cover_image_id) {
    const data = await readFile(new URL(`./seed/${file}`, import.meta.url));
    const [{ insertId }] = await pool.execute(
      "INSERT INTO media (mime, width, height, size, data) VALUES (?, ?, ?, ?, ?)",
      [MIME[file.split(".").pop().toLowerCase()], width, height, data.length, data],
    );
    await pool.execute("UPDATE posts SET cover_image_id = ?, cover_alt = ? WHERE id = ?", [insertId, alt, post.id]);
    console.log(`Added the cover image to "${slug}".`);
  }
  await pool.execute("INSERT IGNORE INTO app_flags (name) VALUES (?)", [flag]);
  return !post.cover_image_id;
}
