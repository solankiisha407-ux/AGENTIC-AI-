import { connection } from "next/server";
import { getProviderStatus } from "@/lib/llm";

/**
 * GET /api/status
 * Reports which AI provider is active. Only booleans about key presence are
 * returned; the keys themselves never leave the server.
 */
export async function GET() {
  await connection(); // Read environment variables per request, not at build time.
  return Response.json(await getProviderStatus());
}
