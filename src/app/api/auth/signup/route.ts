import { accountsEnabled } from "@/lib/auth/redis";
import { sessionCookies } from "@/lib/auth/session";
import { AccountError, createAccount, describeDevice, normaliseEmail } from "@/lib/auth/users";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** POST /api/auth/signup — creates an account and signs the new user in. */
export async function POST(request: Request) {
  if (!accountsEnabled()) return Response.json({ error: "Accounts are not switched on for this site." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { name?: unknown; email?: unknown; password?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name.replace(/\s+/g, " ").trim() : "";
  const email = typeof body?.email === "string" ? normaliseEmail(body.email) : "";
  const password = typeof body?.password === "string" ? body.password : "";

  if (name.length < 2 || name.length > 60) return Response.json({ error: "Enter your name (2 to 60 characters)." }, { status: 400 });
  if (email.length > 120 || !EMAIL.test(email)) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  if (password.length < 8 || password.length > 200) {
    return Response.json({ error: "Choose a password of at least 8 characters." }, { status: 400 });
  }

  try {
    const user = await createAccount({ name, email, password }, describeDevice(request.headers.get("user-agent")));
    const headers = new Headers({ "Content-Type": "application/json" });
    for (const cookie of sessionCookies(user)) headers.append("Set-Cookie", cookie);
    return new Response(JSON.stringify({ user }), { status: 201, headers });
  } catch (error) {
    if (error instanceof AccountError) return Response.json({ error: error.message }, { status: 409 });
    return Response.json({ error: "The account could not be created right now. Try again in a moment." }, { status: 502 });
  }
}
