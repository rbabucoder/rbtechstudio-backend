/**
 * Starting data, run on every server start after the migration. Both steps
 * do nothing once they have run.
 */
import { readFile } from "node:fs/promises";
import { hashPassword } from "../auth/password.js";
import { config } from "../config.js";
import { revalidateWebsite } from "../revalidate.js";
import { deleteUnusedMedia } from "../routes/media.js";
import { addInternalLinks } from "./internal-links.js";
import { addNewPosts } from "./new-posts.js";
import { pool } from "./pool.js";

/**
 * The first admin comes from ADMIN_EMAIL / ADMIN_PASSWORD, because the host
 * has no shell to run a "create user" command. Used only while the users
 * table is empty; after that, manage people from the dashboard.
 */
async function ensureFirstAdmin() {
  const [[{ total }]] = await pool.query("SELECT COUNT(*) AS total FROM users");
  if (Number(total) > 0) return;

  const { email, password, name } = config.firstAdmin;
  if (!email || !password) {
    console.warn("No dashboard users yet: set ADMIN_EMAIL and ADMIN_PASSWORD, then restart to create the first admin.");
    return;
  }
  if (password.length < 10) {
    console.warn("ADMIN_PASSWORD must be at least 10 characters; first admin not created.");
    return;
  }

  await pool.execute("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')", [
    name,
    email.trim().toLowerCase(),
    await hashPassword(password),
  ]);
  console.log(`Created the first admin user (${email}).`);
}

/**
 * Copies the website's original articles into the posts table once. The flag
 * row stops them coming back after someone deletes them in the dashboard.
 */
async function seedStarterPosts() {
  const [[done]] = await pool.execute("SELECT 1 AS yes FROM app_flags WHERE name = 'starter_posts_seeded'");
  if (done) return;

  // INSERT IGNORE + flag set last: a failed run simply tries again next start.
  const posts = JSON.parse(await readFile(new URL("./seed/posts.json", import.meta.url), "utf8"));
  for (const p of posts) {
    await pool.execute(
      `INSERT IGNORE INTO posts (slug, title, excerpt, category, tags, service, accent, author, body, status, published_on,
                                 seo_title, seo_description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?, ?)`,
      [
        p.slug, p.title, p.excerpt, p.category, JSON.stringify(p.tags), p.service, p.accent, p.author,
        JSON.stringify(p.body), p.date, p.seoTitle ?? "", p.seoDescription ?? "",
      ],
    );
  }
  await pool.execute("INSERT IGNORE INTO app_flags (name) VALUES ('starter_posts_seeded')");
  console.log(`Added ${posts.length} starter blog posts.`);
}

export async function seed() {
  await ensureFirstAdmin();
  await seedStarterPosts();
  const linksChanged = await addInternalLinks(pool);
  const postsChanged = await addNewPosts(pool);
  if (linksChanged || postsChanged) revalidateWebsite();
  await deleteUnusedMedia();
}
