import { accountsEnabled } from "@/lib/auth/redis";
import { readSession } from "@/lib/auth/session";
import { AccountError, allowAgain, normaliseEmail, removeAccount } from "@/lib/auth/users";

/**
 * POST /api/admin/accounts — admins only.
 *   { action: "remove", email }  deletes the account, signs that person out and blocks the email
 *   { action: "allow", email }   lets a removed email sign up again
 */
export async function POST(request: Request) {
  if (!accountsEnabled()) return Response.json({ error: "Accounts are not switched on for this site." }, { status: 503 });

  const admin = readSession(request);
  if (!admin) return Response.json({ error: "Sign in first." }, { status: 401 });
  if (admin.role !== "admin") return Response.json({ error: "Only the admin can do this." }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { action?: unknown; email?: unknown } | null;
  const email = typeof body?.email === "string" ? normaliseEmail(body.email) : "";
  if (!email || email.length > 120) return Response.json({ error: "No account was named." }, { status: 400 });

  try {
    if (body?.action === "remove") {
      if (email === admin.email) return Response.json({ error: "You can't remove your own account." }, { status: 400 });
      await removeAccount(email);
    } else if (body?.action === "allow") {
      await allowAgain(email);
    } else {
      return Response.json({ error: "Unknown action." }, { status: 400 });
    }
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof AccountError) return Response.json({ error: error.message }, { status: 409 });
    return Response.json({ error: "The accounts database could not be updated right now." }, { status: 502 });
  }
}
