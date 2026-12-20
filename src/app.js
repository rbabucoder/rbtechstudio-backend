import cors from "cors";
import express from "express";
import helmet from "helmet";
import { config } from "./config.js";
import { pool } from "./db/pool.js";
import { adminRouter } from "./routes/admin.js";
import { authRouter } from "./routes/auth.js";
import { enquiriesRouter } from "./routes/enquiries.js";
import { adminMediaRouter, publicMediaRouter } from "./routes/media.js";
import { adminPageSeoRouter, publicPageSeoRouter } from "./routes/page-seo.js";
import { adminPostsRouter, publicPostsRouter } from "./routes/posts.js";
import { usersRouter } from "./routes/users.js";

export const app = express();

app.disable("x-powered-by");
// Behind one proxy (Nginx, Render, Railway…) so req.ip is the real visitor IP.
app.set("trust proxy", 1);

app.use(helmet());
app.use(
  cors({
    origin: config.corsOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Image-Width", "X-Image-Height"],
    exposedHeaders: ["Content-Disposition"],
    maxAge: 86_400, // browsers cache the preflight for a day
  }),
);
// Blog articles are the largest bodies (a long post is around 30 KB of JSON).
app.use(express.json({ limit: "512kb" }));

app.get("/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true, db: "up" });
  } catch {
    res.status(503).json({ ok: false, db: "down" });
  }
});

app.use("/api/enquiries", enquiriesRouter);
app.use("/api/auth", authRouter);
app.use("/api/posts", publicPostsRouter);
app.use("/api/admin/posts", adminPostsRouter);
app.use("/api/page-seo", publicPageSeoRouter);
app.use("/api/admin/page-seo", adminPageSeoRouter);
app.use("/api/media", publicMediaRouter);
app.use("/api/admin/media", adminMediaRouter);
app.use("/api/admin/users", usersRouter);
app.use("/api/admin", adminRouter);

app.use((_req, res) => {
  res.status(404).json({ ok: false, error: "Not found" });
});

// Express 5 forwards rejected async handlers here automatically.
app.use((err, _req, res, _next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ ok: false, error: "Invalid JSON body" });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ ok: false, error: "Request body too large" });
  }
  // MySQL's max_allowed_packet is smaller than the upload.
  if (err.code === "ER_NET_PACKET_TOO_LARGE") {
    return res.status(413).json({ ok: false, error: "This image is too large for the database. Try a smaller one." });
  }
  console.error(err);
  res.status(500).json({ ok: false, error: "Something went wrong. Please try again." });
});
