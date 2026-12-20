import "server-only";

/**
 * A tiny client for Upstash Redis over its REST API, which is where accounts and the
 * sign-in log are kept. Upstash's free plan needs no credit card. Using plain fetch
 * means no database driver has to be added to the project.
 *
 * When the two variables below are not set, accounts are switched off and the site
 * is open to everyone, exactly as it was before accounts existed.
 */

const url = () => (process.env.UPSTASH_REDIS_REST_URL?.trim() ?? "").replace(/\/$/, "");
const token = () => process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ?? "";

/** True when a database is configured, which is what switches accounts on. */
export const accountsEnabled = () => Boolean(url() && token());

/** The database token, used to derive a signing secret when SESSION_SECRET is not set. */
export const databaseToken = token;

type Command = (string | number)[];

/** Runs several Redis commands in one request and returns their results in order. */
export async function pipeline(commands: Command[]): Promise<unknown[]> {
  if (!accountsEnabled()) throw new Error("The accounts database is not set up.");

  let response: Response;
  try {
    response = await fetch(`${url()}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
  } catch {
    throw new Error("The accounts database could not be reached.");
  }
  if (!response.ok) throw new Error(`The accounts database answered with status ${response.status}.`);

  const results = (await response.json()) as { result?: unknown; error?: string }[];
  return results.map((entry) => {
    if (entry.error) throw new Error(`The accounts database rejected a command: ${entry.error}`);
    return entry.result;
  });
}

export async function redis(...command: Command): Promise<unknown> {
  return (await pipeline([command]))[0];
}
