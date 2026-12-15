import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt);

/*
 * Passwords are hashed with scrypt (built into Node, no native add-on to
 * compile on the host). Stored as "scrypt$N$r$p$salt$hash" so the cost can be
 * raised later without breaking existing hashes.
 */
const N = 16_384;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, KEY_LENGTH, { N, r: R, p: P });
  return ["scrypt", N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

export async function verifyPassword(password, stored) {
  const [algorithm, n, r, p, saltB64, keyB64] = String(stored).split("$");
  if (algorithm !== "scrypt" || !saltB64 || !keyB64) return false;

  const expected = Buffer.from(keyB64, "base64");
  const actual = await scryptAsync(password, Buffer.from(saltB64, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
  });
  return timingSafeEqual(actual, expected);
}

/**
 * Hash checked when the email is unknown, so a wrong email takes as long as
 * a wrong password and response times do not reveal which accounts exist.
 */
let dummyHash;
export async function verifyAgainstDummy(password) {
  dummyHash ??= await hashPassword("not-a-real-password");
  await verifyPassword(password, dummyHash);
  return false;
}
