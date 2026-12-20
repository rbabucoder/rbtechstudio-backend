import { z } from "zod";

/*
 * Keep these lists in sync with the frontend:
 *   categories → frontend/data/blog.ts (BlogCategory)
 *   services   → frontend/data/services.ts (ServiceSlug)
 */
export const BLOG_CATEGORIES = ["Guides", "Development", "SEO", "E-commerce", "AI & Automation"];

export const SERVICE_SLUGS = [
  "web-development",
  "ecommerce",
  "wordpress-development",
  "custom-web-applications",
  "backend-portals",
  "seo-optimization",
  "android-app-development",
  "ai-chatbot-development",
];

export const ACCENTS = ["purple", "yellow", "orange"];
export const POST_STATUSES = ["draft", "published"];

const text = (max) => z.string().trim().min(1, "Cannot be empty").max(max);

/** One piece of an article; the website renders each type with its own style. */
const block = z.discriminatedUnion("type", [
  z.object({ type: z.literal("p"), text: text(5000) }),
  z.object({ type: z.literal("h2"), text: text(200) }),
  z.object({ type: z.literal("h3"), text: text(200) }),
  z.object({ type: z.literal("ul"), items: z.array(text(1000)).min(1).max(50) }),
  z.object({ type: z.literal("ol"), items: z.array(text(1000)).min(1).max(50) }),
  z.object({ type: z.literal("tip"), title: text(100), text: text(2000) }),
  z.object({ type: z.literal("quote"), text: text(1000) }),
]);

export const postSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Slug must be at least 3 characters")
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens only"),
  title: z.string().trim().min(5, "Title must be at least 5 characters").max(200),
  excerpt: z.string().trim().min(20, "Summary must be at least 20 characters").max(300),
  category: z.enum(BLOG_CATEGORIES, { error: "Choose a category" }),
  tags: z.array(z.string().trim().min(1).max(40)).max(10, "Up to 10 tags").default([]),
  service: z.enum(SERVICE_SLUGS, { error: "Choose a service" }),
  accent: z.enum(ACCENTS).default("purple"),
  author: z.string().trim().min(2).max(100).default("RBTechstudio Team"),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD")
    .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), "Invalid date"),
  status: z.enum(POST_STATUSES).default("draft"),
  body: z.array(block).min(1, "Write the article before saving").max(500),

  /** Uploaded image (POST /api/admin/media), or null for the generated colour cover. */
  coverImageId: z.number().int().positive().nullable().default(null),
  coverAlt: z.string().trim().max(200, "Keep the image description under 200 characters").default(""),

  /* Search engines. Empty = use the title / summary. Google shows about 60 and 160 characters. */
  seoTitle: z.string().trim().max(120, "Keep the search title under 120 characters").default(""),
  seoDescription: z.string().trim().max(200, "Keep the search description under 200 characters").default(""),
  /** Hide this post from search engines (noindex, left out of the sitemap). */
  noindex: z.boolean().default(false),
  /** Ask search engines not to follow the links in this post. */
  nofollow: z.boolean().default(false),

  /** The main search phrase this post should rank for (checked in the dashboard). */
  focusKeyword: z.string().trim().max(100, "Keep the focus keyword under 100 characters").default(""),
  /** Other phrases people search for; sent as meta keywords and in the article data. */
  keywords: z
    .array(z.string().trim().min(1).max(60, "Keep each keyword under 60 characters"))
    .max(15, "Up to 15 keywords")
    .default([]),

  /* Social sharing (WhatsApp, LinkedIn, Facebook, X). Empty = use the search title / description. */
  ogTitle: z.string().trim().max(120, "Keep the social title under 120 characters").default(""),
  ogDescription: z.string().trim().max(200, "Keep the social description under 200 characters").default(""),

  /** Original address when the article was first published elsewhere; empty = this post. */
  canonicalUrl: z
    .string()
    .trim()
    .max(300, "Keep the address under 300 characters")
    .refine((v) => v === "" || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(v), "Use a full address starting with https://")
    .default(""),

  /** Questions and answers shown at the end of the post and sent to Google as FAQ data. */
  faq: z
    .array(z.object({ question: text(200), answer: text(1500) }))
    .max(20, "Up to 20 questions")
    .default([]),
});
