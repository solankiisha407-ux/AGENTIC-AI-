import { accountsEnabled } from "@/lib/auth/redis";
import { readSession } from "@/lib/auth/session";
import { adminOverview } from "@/lib/auth/users";

/** GET /api/admin/overview — every account and the recent sign-ins. Admins only. */
export async function GET(request: Request) {
  if (!accountsEnabled()) return Response.json({ error: "Accounts are not switched on for this site." }, { status: 503 });

  const user = readSession(request);
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (user.role !== "admin") return Response.json({ error: "Only the admin can see this." }, { status: 403 });

  try {
    return Response.json(await adminOverview(), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "The accounts database could not be read right now." }, { status: 502 });
  }
}
