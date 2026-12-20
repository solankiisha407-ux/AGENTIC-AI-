import { accountsEnabled } from "@/lib/auth/redis";
import { readSession } from "@/lib/auth/session";

/**
 * GET /api/auth/me — who is signed in.
 * `enabled` is false when no accounts database is configured; the site is then open to everyone.
 */
export async function GET(request: Request) {
  return Response.json(
    { enabled: accountsEnabled(), user: readSession(request), adminConfigured: Boolean(process.env.ADMIN_EMAIL?.trim()) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
