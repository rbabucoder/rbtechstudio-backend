/**
 * Internal links inside blog articles, added to the live posts once.
 *
 * seed/internal-links.json lists, per post slug, phrases to turn into links
 * ([phrase](/path), rendered by the website's InlineText) and an optional
 * closing paragraph. Only the first match of each phrase is linked, never
 * inside a heading or an existing link, so edits made in the dashboard are
 * kept; a phrase that is no longer in the article is skipped.
 */
import { readFile } from "node:fs/promises";

const LINK = /\[[^\]\n]+\]\([^)\s]+\)/g;

/** Index of the first `phrase` in `text` that is not already inside a link, or -1. */
function findOutsideLinks(text, phrase) {
  const taken = [...text.matchAll(LINK)].map((m) => [m.index, m.index + m[0].length]);
  let from = 0;
  for (;;) {
    const at = text.indexOf(phrase, from);
    if (at === -1) return -1;
    if (!taken.some(([start, end]) => at < end && at + phrase.length > start)) return at;
    from = at + 1;
  }
}

/** Returns the new body and how many links were added; the input is not changed. */
export function addLinksToBody(body, { links = [], append } = {}) {
  const next = structuredClone(body);
  let added = 0;

  for (const [phrase, href] of links) {
    // Already linked to this page somewhere in the article: nothing to do.
    if (JSON.stringify(next).includes(`](${href})`)) continue;

    outer: for (const block of next) {
      if (block.type === "h2" || block.type === "h3") continue;

      // [object, key] pairs holding the block's text: one for a paragraph, one per list item.
      const slots = block.items ? block.items.map((_, i) => [block.items, i]) : [[block, "text"]];
      for (const [owner, key] of slots) {
        const text = owner[key];
        const at = findOutsideLinks(text, phrase);
        if (at === -1) continue;
        owner[key] = `${text.slice(0, at)}[${phrase}](${href})${text.slice(at + phrase.length)}`;
        added++;
        break outer;
      }
    }
  }

  if (append && !next.some((block) => block.type === "p" && block.text === append)) {
    next.push({ type: "p", text: append });
    added++;
  }
  return { body: next, added };
}

export async function addInternalLinks(pool) {
  const FLAG = "blog_internal_links_v1";
  const [[done]] = await pool.execute("SELECT 1 AS yes FROM app_flags WHERE name = ?", [FLAG]);
  if (done) return false;

  const plan = JSON.parse(await readFile(new URL("./seed/internal-links.json", import.meta.url), "utf8"));
  let changed = 0;
  for (const [slug, rules] of Object.entries(plan)) {
    const [[row]] = await pool.execute("SELECT id, body FROM posts WHERE slug = ?", [slug]);
    if (!row) continue;
    const { body, added } = addLinksToBody(JSON.parse(row.body), rules);
    if (!added) continue;
    await pool.execute("UPDATE posts SET body = ? WHERE id = ?", [JSON.stringify(body), row.id]);
    changed++;
    console.log(`Internal links: ${added} added to "${slug}".`);
  }
  await pool.execute("INSERT IGNORE INTO app_flags (name) VALUES (?)", [FLAG]);
  return changed > 0;
}
