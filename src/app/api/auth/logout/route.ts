import { clearedCookies } from "@/lib/auth/session";

/** POST /api/auth/logout — removes the session cookie. */
export async function POST() {
  const headers = new Headers({ "Content-Type": "application/json" });
  for (const cookie of clearedCookies()) headers.append("Set-Cookie", cookie);
  return new Response(JSON.stringify({ ok: true }), { headers });
}
