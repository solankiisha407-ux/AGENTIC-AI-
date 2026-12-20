import "server-only";
import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { accountsEnabled, databaseToken } from "./redis";

/**
 * Sessions and passwords.
 *
 * A session is a signed cookie: the user's details plus an expiry, with an HMAC so it
 * cannot be forged or edited. Checking it needs no database call. Passwords are never
 * stored: only a salted scrypt hash is.
 */

export type Role = "admin" | "user";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export const SESSION_COOKIE = "newus_session";
/** Not secret: lets the browser keep each person's saved chats separate. */
export const USER_COOKIE = "newus_uid";
const THIRTY_DAYS = 60 * 60 * 24 * 30;

/** SESSION_SECRET if set; otherwise a key derived from the database token, which is itself secret. */
function secret(): Buffer {
  const explicit = process.env.SESSION_SECRET?.trim();
  return createHash("sha256").update(explicit ? `explicit|${explicit}` : `newus-session|${databaseToken()}`).digest();
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

/** Emails listed in ADMIN_EMAIL (comma separated) are admins. Checked on every admin request. */
export function isAdminEmail(email: string): boolean {
  const admins = (process.env.ADMIN_EMAIL ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.toLowerCase());
}

function cookie(name: string, value: string, maxAge: number, httpOnly: boolean): string {
  const parts = [`${name}=${value}`, "Path=/", "SameSite=Lax", `Max-Age=${maxAge}`];
  if (httpOnly) parts.push("HttpOnly");
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

/** The Set-Cookie headers that sign a user in. */
export function sessionCookies(user: SessionUser): string[] {
  const payload = Buffer.from(JSON.stringify({ ...user, exp: Date.now() + THIRTY_DAYS * 1000 })).toString("base64url");
  return [cookie(SESSION_COOKIE, `${payload}.${sign(payload)}`, THIRTY_DAYS, true), cookie(USER_COOKIE, user.id, THIRTY_DAYS, false)];
}

/** The Set-Cookie headers that sign a user out. */
export const clearedCookies = () => [cookie(SESSION_COOKIE, "", 0, true), cookie(USER_COOKIE, "", 0, false)];

/** Reads and verifies the session cookie. Returns null when it is missing, forged or expired. */
export function readSession(request: Request): SessionUser | null {
  if (!accountsEnabled()) return null;
  const header = request.headers.get("cookie") ?? "";
  const raw = header
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  if (!raw) return null;

  const [payload, signature] = raw.split(".");
  if (!payload || !signature) return null;
  const expected = sign(payload);
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as SessionUser & { exp: number };
    if (typeof data.exp !== "number" || data.exp < Date.now()) return null;
    if (typeof data.id !== "string" || typeof data.email !== "string" || typeof data.name !== "string") return null;
    // The admin list is read fresh, so removing someone from ADMIN_EMAIL takes effect at once.
    return { id: data.id, email: data.email, name: data.name, role: isAdminEmail(data.email) ? "admin" : "user" };
  } catch {
    return null;
  }
}

/** A salted scrypt hash, stored as "salt:hash". */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, expected.length || 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export const newUserId = () => randomBytes(9).toString("base64url");
