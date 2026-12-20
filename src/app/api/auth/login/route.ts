import { accountsEnabled } from "@/lib/auth/redis";
import { sessionCookies } from "@/lib/auth/session";
import { AccountError, describeDevice, normaliseEmail, signIn } from "@/lib/auth/users";

/** POST /api/auth/login — checks the password, records the sign-in, and sets the session cookie. */
export async function POST(request: Request) {
  if (!accountsEnabled()) return Response.json({ error: "Accounts are not switched on for this site." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
  const email = typeof body?.email === "string" ? normaliseEmail(body.email) : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password || email.length > 120 || password.length > 200) {
    return Response.json({ error: "Enter your email and password." }, { status: 400 });
  }

  try {
    const user = await signIn(email, password, describeDevice(request.headers.get("user-agent")));
    const headers = new Headers({ "Content-Type": "application/json" });
    for (const cookie of sessionCookies(user)) headers.append("Set-Cookie", cookie);
    return new Response(JSON.stringify({ user }), { status: 200, headers });
  } catch (error) {
    if (error instanceof AccountError) return Response.json({ error: error.message }, { status: 401 });
    return Response.json({ error: "Sign-in is unavailable right now. Try again in a moment." }, { status: 502 });
  }
}
