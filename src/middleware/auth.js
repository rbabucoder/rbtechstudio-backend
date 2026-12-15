import { findSessionUser } from "../auth/sessions.js";

export const bearerToken = (req) => {
  const header = req.get("authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
};

/** Requires a valid session. Sets `req.user` ({ id, name, email, role }) and `req.token`. */
export async function authenticate(req, res, next) {
  const token = bearerToken(req);
  const user = token ? await findSessionUser(token) : null;
  if (!user) {
    return res.status(401).json({ ok: false, error: "Please log in again." });
  }
  req.user = user;
  req.token = token;
  next();
}

/** Use after `authenticate`: only these roles may continue. */
export const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ ok: false, error: "You do not have access to this." });
    }
    next();
  };
