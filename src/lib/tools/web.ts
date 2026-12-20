import "server-only";
import type { ToolImpl } from "./types";

/**
 * Web search for the Research agent, through Tavily (a search API built for AI agents).
 * Its free plan gives 1,000 searches a month with no credit card. Without a key the
 * tool is switched off and the agent works from offline notes and model knowledge.
 */

export interface WebResult {
  title: string;
  url: string;
  /** The site's name, e.g. "example.com". */
  site: string;
  /** A short extract of the page, as returned by the search service. */
  snippet: string;
  published?: string;
}

export interface WebSearchData {
  query: string;
  results: WebResult[];
}

const DEFAULT_URL = "https://api.tavily.com";
const MAX_RESULTS = 5;
const SNIPPET_CHARS = 700;

const key = () => process.env.TAVILY_API_KEY?.trim() ?? "";

/** True when a search key is set and web search has not been switched off. */
export function webSearchEnabled(): boolean {
  return Boolean(key()) && (process.env.NEWUS_WEB_SEARCH ?? "").trim().toLowerCase() !== "off";
}

interface TavilyResponse {
  results?: { title?: string; url?: string; content?: string; published_date?: string | null }[];
  error?: string | { message?: string };
  detail?: { error?: string } | unknown;
}

function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export const webSearch: ToolImpl = async (input) => {
  if (!webSearchEnabled()) throw new Error("Web search is not set up on this server.");

  const query = String(input.query ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (query.length < 2) throw new Error("web_search needs a search query.");

  const base = (process.env.TAVILY_BASE_URL?.trim() || DEFAULT_URL).replace(/\/$/, "");
  let response: Response;
  try {
    response = await fetch(`${base}/search`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        search_depth: "basic", // 1 credit per search; "advanced" would cost 2.
        max_results: MAX_RESULTS,
        topic: /\b(news|headline|headlines|breaking)\b/i.test(query) ? "news" : "general",
        include_answer: false,
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    throw new Error(timedOut ? "The web search took too long to answer." : "The web search service could not be reached.");
  }

  const data = (await response.json().catch(() => null)) as TavilyResponse | null;
  if (!response.ok) {
    if (response.status === 401) throw new Error("The web search key was rejected. Check TAVILY_API_KEY.");
    if (response.status === 429) throw new Error("Web search is rate limited right now. Try again in a minute.");
    if (response.status === 432 || response.status === 433) {
      throw new Error("The free web search allowance for this month has been used up.");
    }
    throw new Error(`The web search service answered with status ${response.status}.`);
  }
  if (!data || !Array.isArray(data.results)) throw new Error("The web search service sent an answer that could not be read.");

  // Only keep ordinary web links, and keep extracts short: they are passed to the AI model.
  const results: WebResult[] = data.results
    .filter((entry) => typeof entry.url === "string" && /^https?:\/\//i.test(entry.url))
    .slice(0, MAX_RESULTS)
    .map((entry) => ({
      title: (entry.title ?? "").replace(/\s+/g, " ").trim().slice(0, 140) || siteOf(entry.url ?? ""),
      url: entry.url as string,
      site: siteOf(entry.url as string),
      snippet: (entry.content ?? "").replace(/\s+/g, " ").trim().slice(0, SNIPPET_CHARS),
      published: entry.published_date ?? undefined,
    }));

  const payload: WebSearchData = { query, results };
  return {
    summary: results.length
      ? `Found ${results.length} pages: ${[...new Set(results.map((result) => result.site))].join(", ")}`
      : "The search returned no pages",
    data: payload,
  };
};
