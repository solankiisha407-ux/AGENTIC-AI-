import "server-only";
import { pipeline, redis } from "./redis";
import { hashPassword, isAdminEmail, newUserId, verifyPassword, type SessionUser } from "./session";

/**
 * Accounts and the sign-in log, stored in Redis:
 *   newus:user:<email>    the account (JSON, with the password hash)
 *   newus:users           every email, ordered by when the account was created
 *   newus:stats:<email>   counters: sign-ins, messages, last sign-in, last active
 *   newus:logins          the most recent sign-ins, newest first
 *   newus:fail:<email>    failed sign-in attempts in the last 15 minutes
 *   newus:blocked         emails the admin removed, which may not sign up again
 */

interface StoredUser {
  id: string;
  name: string;
  email: string;
  password: string;
  createdAt: number;
}

export interface LoginEntry {
  name: string;
  email: string;
  at: number;
  /** A rough description such as "Chrome on Windows". */
  device: string;
  /** "signup" for the sign-in that follows creating an account. */
  kind: "login" | "signup";
}

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  createdAt: number;
  logins: number;
  messages: number;
  lastLogin: number | null;
  lastSeen: number | null;
}

const LOGIN_LOG_SIZE = 300;
const MAX_FAILED_ATTEMPTS = 8;
const LOCK_SECONDS = 15 * 60;

const userKey = (email: string) => `newus:user:${email}`;
const statsKey = (email: string) => `newus:stats:${email}`;
const failKey = (email: string) => `newus:fail:${email}`;

export class AccountError extends Error {}

export const normaliseEmail = (email: string) => email.trim().toLowerCase();

/** A short, readable guess at the browser and system from the User-Agent header. */
export function describeDevice(userAgent: string | null): string {
  const ua = userAgent ?? "";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Unknown browser";
  const system = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "unknown system";
  return `${browser} on ${system}`;
}

function toSession(user: StoredUser): SessionUser {
  return { id: user.id, email: user.email, name: user.name, role: isAdminEmail(user.email) ? "admin" : "user" };
}

async function logSignIn(user: StoredUser, device: string, kind: LoginEntry["kind"]): Promise<void> {
  const now = Date.now();
  const entry: LoginEntry = { name: user.name, email: user.email, at: now, device, kind };
  await pipeline([
    ["LPUSH", "newus:logins", JSON.stringify(entry)],
    ["LTRIM", "newus:logins", 0, LOGIN_LOG_SIZE - 1],
    ["HINCRBY", statsKey(user.email), "logins", 1],
    ["HSET", statsKey(user.email), "lastLogin", now, "lastSeen", now],
    ["DEL", failKey(user.email)],
  ]);
}

export async function createAccount(input: { name: string; email: string; password: string }, device: string): Promise<SessionUser> {
  const user: StoredUser = {
    id: newUserId(),
    name: input.name,
    email: input.email,
    password: hashPassword(input.password),
    createdAt: Date.now(),
  };
  if ((await redis("SISMEMBER", "newus:blocked", user.email)) === 1) {
    throw new AccountError("This email can't be used to create an account here.");
  }
  // NX: only succeeds if no account has this email yet.
  const created = await redis("SET", userKey(user.email), JSON.stringify(user), "NX");
  if (created !== "OK") throw new AccountError("An account with this email already exists. Sign in instead.");

  await redis("ZADD", "newus:users", user.createdAt, user.email);
  await logSignIn(user, device, "signup");
  return toSession(user);
}

export async function signIn(email: string, password: string, device: string): Promise<SessionUser> {
  const [attempts, raw] = await pipeline([
    ["GET", failKey(email)],
    ["GET", userKey(email)],
  ]);
  if (Number(attempts ?? 0) >= MAX_FAILED_ATTEMPTS) {
    throw new AccountError("Too many failed attempts. Wait 15 minutes and try again.");
  }

  const user = typeof raw === "string" ? (JSON.parse(raw) as StoredUser) : null;
  // The same message whether the email or the password is wrong, so accounts cannot be discovered.
  if (!user || !verifyPassword(password, user.password)) {
    await pipeline([
      ["INCR", failKey(email)],
      ["EXPIRE", failKey(email), LOCK_SECONDS],
    ]);
    throw new AccountError("That email and password do not match an account.");
  }

  await logSignIn(user, device, "login");
  return toSession(user);
}

/**
 * True while the account behind a session still exists. A session cookie is valid for
 * 30 days on its own, so this is what makes removing an account take effect at once.
 * The id is compared too: an account re-created with the same email is a different account.
 */
export async function accountStillExists(session: SessionUser): Promise<boolean> {
  const raw = await redis("GET", userKey(session.email));
  if (typeof raw !== "string") return false;
  try {
    return (JSON.parse(raw) as StoredUser).id === session.id;
  } catch {
    return false;
  }
}

/** Counts a message for the admin page. Never allowed to break the message itself. */
export async function recordMessage(email: string): Promise<void> {
  try {
    await pipeline([
      ["HINCRBY", statsKey(email), "messages", 1],
      ["HSET", statsKey(email), "lastSeen", Date.now()],
    ]);
  } catch {
    // Statistics are best-effort.
  }
}

/** Deletes an account and blocks its email from signing up again. Admin accounts cannot be removed. */
export async function removeAccount(email: string): Promise<void> {
  if (isAdminEmail(email)) throw new AccountError("An admin account can't be removed. Take the email out of ADMIN_EMAIL first.");
  // Check first, so that a mistyped email is not added to the removed list.
  if ((await redis("GET", userKey(email))) === null) throw new AccountError("That account no longer exists.");
  await pipeline([
    ["DEL", userKey(email)],
    ["DEL", statsKey(email)],
    ["DEL", failKey(email)],
    ["ZREM", "newus:users", email],
    ["SADD", "newus:blocked", email],
  ]);
}

/** Lets a removed email sign up again. */
export async function allowAgain(email: string): Promise<void> {
  await redis("SREM", "newus:blocked", email);
}

/** Redis returns a hash as a flat list: [field, value, field, value, ...]. */
function hashToRecord(flat: unknown): Record<string, string> {
  const record: Record<string, string> = {};
  if (Array.isArray(flat)) {
    for (let i = 0; i + 1 < flat.length; i += 2) record[String(flat[i])] = String(flat[i + 1]);
  } else if (flat && typeof flat === "object") {
    for (const [key, value] of Object.entries(flat)) record[key] = String(value);
  }
  return record;
}

export async function adminOverview(): Promise<{ users: UserSummary[]; logins: LoginEntry[]; blocked: string[] }> {
  const [emailsRaw, loginsRaw, blockedRaw] = await pipeline([
    ["ZRANGE", "newus:users", 0, 499, "REV"],
    ["LRANGE", "newus:logins", 0, 99],
    ["SMEMBERS", "newus:blocked"],
  ]);
  const emails = (Array.isArray(emailsRaw) ? emailsRaw : []).map(String);

  const details = emails.length
    ? await pipeline(emails.flatMap((email) => [["GET", userKey(email)], ["HGETALL", statsKey(email)]] as (string | number)[][]))
    : [];

  const users: UserSummary[] = [];
  emails.forEach((email, index) => {
    const raw = details[index * 2];
    if (typeof raw !== "string") return;
    const user = JSON.parse(raw) as StoredUser;
    const stats = hashToRecord(details[index * 2 + 1]);
    users.push({
      id: user.id,
      name: user.name,
      email: user.email,
      role: isAdminEmail(user.email) ? "admin" : "user",
      createdAt: user.createdAt,
      logins: Number(stats.logins ?? 0),
      messages: Number(stats.messages ?? 0),
      lastLogin: stats.lastLogin ? Number(stats.lastLogin) : null,
      lastSeen: stats.lastSeen ? Number(stats.lastSeen) : null,
    });
  });

  const logins = (Array.isArray(loginsRaw) ? loginsRaw : []).flatMap((entry) => {
    try {
      return [JSON.parse(String(entry)) as LoginEntry];
    } catch {
      return [];
    }
  });

  const blocked = (Array.isArray(blockedRaw) ? blockedRaw : []).map(String).sort();
  return { users, logins, blocked };
}
