import { Router } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { pool } from "../db/pool.js";
import { enquirySchema } from "../validation/enquiry.js";
import { sendEnquiryConfirmation, sendEnquiryNotification } from "../mail.js";

export const enquiriesRouter = Router();

/** 5 submissions per IP per 10 minutes: stops spam bursts, in memory (no extra DB work). */
const submitLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { ok: false, error: "Too many enquiries. Please try again in a few minutes." },
});

const INSERT_SQL = `
  INSERT INTO enquiries
    (source, name, email, phone, country, service, budget, message, ip, user_agent)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

enquiriesRouter.post("/", submitLimiter, async (req, res) => {
  const parsed = enquirySchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(422).json({
      ok: false,
      error: "Please check the highlighted fields.",
      fields: z.flattenError(parsed.error).fieldErrors,
    });
  }

  const data = parsed.data;

  const [result] = await pool.execute(INSERT_SQL, [
    data.source,
    data.name,
    data.email,
    data.phone,
    data.country ?? null,
    data.service,
    data.budget ?? null,
    data.message ?? null,
    req.ip ?? null,
    (req.get("user-agent") || "").slice(0, 255) || null,
  ]);

  res.status(201).json({ ok: true, id: result.insertId });

  // After responding, so the visitor never waits on (or sees) the mail server.
  const enquiry = { ...data, id: result.insertId };
  sendEnquiryNotification(enquiry);
  sendEnquiryConfirmation(enquiry);
});
