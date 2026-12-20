import { config } from "./config.js";

/**
 * Tells the Next.js website that blog posts or page SEO settings changed, so
 * the pages, the sitemap and their search tags show the new content on the
 * next visit instead of after their hourly refresh.
 *
 * Fire-and-forget: a failure is logged but never fails the dashboard save
 * (the website still refreshes on its own within the hour).
 */
export function revalidateWebsite() {
  const { url, secret } = config.revalidate;
  if (!url || !secret) return;

  fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-revalidate-secret": secret },
    body: JSON.stringify({ tag: "posts" }),
    signal: AbortSignal.timeout(10_000),
  })
    .then((response) => {
      if (response.ok) console.log("Website blog refreshed.");
      else console.error(`Website refresh failed: HTTP ${response.status}`);
    })
    .catch((error) => console.error("Website refresh failed:", error.message));
}
