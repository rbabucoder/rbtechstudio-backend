import { z } from "zod";

/** Search and sharing settings for one website page. Empty fields = the page's built-in copy. */
export const pageSeoSchema = z.object({
  /** The page's address on the website, e.g. "/" or "/services/ecommerce". */
  path: z
    .string()
    .trim()
    .max(200)
    .regex(/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)?$/, "Invalid page address"),
  seoTitle: z.string().trim().max(120, "Keep the search title under 120 characters").default(""),
  seoDescription: z.string().trim().max(200, "Keep the search description under 200 characters").default(""),
  focusKeyword: z.string().trim().max(100, "Keep the focus keyword under 100 characters").default(""),
  keywords: z
    .array(z.string().trim().min(1).max(60, "Keep each keyword under 60 characters"))
    .max(15, "Up to 15 keywords")
    .default([]),
  ogTitle: z.string().trim().max(120, "Keep the social title under 120 characters").default(""),
  ogDescription: z.string().trim().max(200, "Keep the social description under 200 characters").default(""),
  /** Uploaded image (POST /api/admin/media), or null for the website's default share image. */
  ogImageId: z.number().int().positive().nullable().default(null),
  ogImageAlt: z.string().trim().max(200, "Keep the image description under 200 characters").default(""),
  canonicalUrl: z
    .string()
    .trim()
    .max(300, "Keep the address under 300 characters")
    .refine((v) => v === "" || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(v), "Use a full address starting with https://")
    .default(""),
  noindex: z.boolean().default(false),
  nofollow: z.boolean().default(false),
  /** Questions shown in the page's FAQ section and sent to Google as FAQPage data; empty = built-in questions. */
  faq: z
    .array(
      z.object({
        question: z.string().trim().min(1, "Cannot be empty").max(200),
        answer: z.string().trim().min(1, "Cannot be empty").max(1500),
      }),
    )
    .max(20, "Up to 20 questions")
    .default([]),
});

export const pagePathSchema = pageSeoSchema.shape.path;
