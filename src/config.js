/** All environment-driven settings in one place. */
const env = process.env;

export const config = {
  port: Number(env.PORT) || 4000,
  isProd: env.NODE_ENV === "production",
  /** Password for the /admin dashboard API. Admin routes are disabled when empty. */
  adminToken: env.ADMIN_TOKEN || "",
  corsOrigins: (env.CORS_ORIGINS || "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  db: {
    host: env.DB_HOST || "127.0.0.1",
    port: Number(env.DB_PORT) || 3306,
    user: env.DB_USER || "root",
    password: env.DB_PASSWORD || "",
    database: env.DB_NAME || "my-agency-backend",
    poolSize: Number(env.DB_POOL_SIZE) || 10,
  },
  /** Mailbox used to email new enquiries. Notifications are off when any value is empty. */
  smtp: {
    host: env.SMTP_HOST || "",
    port: Number(env.SMTP_PORT) || 465,
    user: env.SMTP_USER || "",
    password: env.SMTP_PASSWORD || "",
    /** Where notifications go (comma-separated). Defaults to the sending mailbox. */
    notifyTo: env.NOTIFY_EMAIL || env.SMTP_USER || "",
  },
};
