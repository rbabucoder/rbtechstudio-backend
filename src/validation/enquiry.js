import { z } from "zod";

/*
 * Keep these lists in sync with frontend/data/contact.ts.
 * The server never trusts the browser, so it validates everything again.
 */
export const serviceOptions = [
  "Website Design & Development",
  "Landing Page Development",
  "E-commerce Development",
  "WordPress Development",
  "Custom Web Application",
  "CRM / ERP / Business Portal",
  "SEO & Digital Marketing",
  "Android App Development",
  "AI & Chatbot Solutions",
  "Other",
];

export const budgetOptions = [
  "Below ₹25,000",
  "₹25,000 – ₹50,000",
  "₹50,000 – ₹1,00,000",
  "₹1,00,000 – ₹3,00,000",
  "Above ₹3,00,000",
  "Not decided yet",
];

export const countryOptions = [
  "India",
  "United Arab Emirates",
  "United States",
  "United Kingdom",
  "Australia",
  "Canada",
  "Other",
];

const name = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(100, "Name must be under 100 characters")
  .regex(/^[\p{L}\s.'-]+$/u, "Name can only contain letters, spaces, . ' -");

const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Invalid email address"));

/** Optional: missing or empty becomes null. */
const phone = z
  .string()
  .trim()
  .max(20, "Phone number is too long")
  .default("")
  .refine((v) => v === "" || /^\+?[\d\s()-]+$/.test(v), "Invalid phone number")
  .refine((v) => {
    if (v === "") return true;
    const digits = v.replace(/\D/g, "").length;
    return digits >= 7 && digits <= 15;
  }, "Invalid phone number")
  .transform((v) => v || null);

const service = z.enum(serviceOptions, { error: "Invalid service" });

const heroEnquiry = z.object({
  source: z.literal("hero"),
  name,
  email,
  phone,
  service,
});

const contactEnquiry = z.object({
  source: z.literal("contact"),
  name,
  email,
  phone,
  country: z.enum(countryOptions, { error: "Invalid country" }),
  service,
  budget: z
    .union([z.enum(budgetOptions), z.literal("")])
    .optional()
    .transform((v) => v || null),
  message: z.string().trim().min(10).max(3000),
  consent: z.literal(true, { error: "Consent is required" }),
});

const popupEnquiry = z.object({
  source: z.literal("popup"),
  name,
  email,
  phone,
  service,
  // Optional short note: empty becomes null.
  message: z
    .string()
    .trim()
    .max(1000, "Message must be under 1000 characters")
    .default("")
    .transform((v) => v || null),
});

export const enquirySchema = z.discriminatedUnion("source", [
  heroEnquiry,
  contactEnquiry,
  popupEnquiry,
]);
