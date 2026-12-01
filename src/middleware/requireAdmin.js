import { createHash, timingSafeEqual } from "node:crypto";
import rateLimit from "express-rate-limit";
import { config } from "../config.js";

const sha256 = (value) => createHash("sha256").update(value).digest();

/** Wrong passwords: 10 attempts per IP per 15 minutes, to stop guessing. */
const failedLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { ok: false, error: "Too many wrong passwords. Try again in 15 minutes." },
});

/**
 * Protects admin routes with `Authorization: Bearer <ADMIN_TOKEN>`.
 * Hashing both sides first gives equal-length buffers, so the comparison is
 * constant-time and does not leak the token length.
 */
function checkToken(req, res, next) {
  if (!config.adminToken) {
    return res.status(503).json({ ok: false, error: "Admin access is not configured (ADMIN_TOKEN)." });
  }

  const header = req.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";

  if (!token || !timingSafeEqual(sha256(token), sha256(config.adminToken))) {
    return res.status(401).json({ ok: false, error: "Wrong password." });
  }

  next();
}

export const requireAdmin = [failedLoginLimiter, checkToken];
