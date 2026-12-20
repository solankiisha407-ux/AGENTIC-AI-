import { accountsEnabled } from "@/lib/auth/redis";
import { clearedCookies, readSession } from "@/lib/auth/session";
import { accountStillExists } from "@/lib/auth/users";

/**
 * GET /api/auth/me — who is signed in.
 * `enabled` is false when no accounts database is configured; the site is then open to everyone.
 */
export async function GET(request: Request) {
  const headers = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
  let user = readSession(request);

  // If the admin removed this account, sign the browser out. A database hiccup is not a reason to sign anyone out.
  if (user && !(await accountStillExists(user).catch(() => true))) {
    user = null;
    for (const cookie of clearedCookies()) headers.append("Set-Cookie", cookie);
  }

  return new Response(
    JSON.stringify({ enabled: accountsEnabled(), user, adminConfigured: Boolean(process.env.ADMIN_EMAIL?.trim()) }),
    { headers },
  );
}
