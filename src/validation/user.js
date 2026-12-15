import { z } from "zod";

export const ROLES = ["admin", "editor"];

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email("Invalid email address"));

export const name = z
  .string()
  .trim()
  .min(2, "Name must be at least 2 characters")
  .max(100, "Name must be under 100 characters");

export const password = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .max(128, "Password must be under 128 characters");

export const loginSchema = z.object({
  email,
  // Any length here: the rules apply when a password is set, not when it is checked.
  password: z.string().min(1, "Enter your password").max(128),
});

export const createUserSchema = z.object({
  name,
  email,
  password,
  role: z.enum(ROLES),
});

/** Every field optional: only what is sent changes. */
export const updateUserSchema = z
  .object({
    name,
    email,
    password,
    role: z.enum(ROLES),
    isActive: z.boolean(),
  })
  .partial();

export const updateProfileSchema = z.object({ name });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password").max(128),
  newPassword: password,
});
