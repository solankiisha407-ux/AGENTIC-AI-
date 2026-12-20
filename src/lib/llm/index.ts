import "server-only";
import type { CompletionRequest, CompletionResult, LLMProvider } from "./types";

/**
 * AI providers. Every provider here offers a free tier and speaks the OpenAI
 * chat-completions format, so one client covers them all.
 *
 * Several keys can be set at once. The first provider is the primary; the others are
 * backups that take over, in order, when the one before fails or hits its rate limit.
 */

interface ProviderSpec {
  id: string;
  label: string;
  /** Environment variable holding the key, e.g. GROQ_API_KEY. */
  keyEnv: string;
  baseUrl: string;
  /** Model used unless <ID>_MODEL is set or discovery picks another. */
  model: string;
  /** Where a free key is created. Shown in Settings. */
  keysUrl: string;
  /** Whether a given model of this provider can look at pictures. */
  sees: (model: string) => boolean;
  /** Things worth knowing before using this provider. Shown in Settings. */
  caution?: string;
  /**
   * Model names change and differ between accounts. When set, the provider's model
   * list is fetched and this chooses the model. It must never pick a paid model.
   */
  choose?: (available: string[], preferred: string) => string | null;
}

/** Groq: every model is on the free tier. Skip speech and safety models. */
function chooseGroq(available: string[], preferred: string): string | null {
  const chat = available.filter((id) => !/whisper|guard|safeguard|tts|orpheus|speech|embed|compound/i.test(id));
  if (chat.includes(preferred)) return preferred;
  const order = [/llama-3\.3-70b/i, /llama.*70b/i, /llama-4/i, /gpt-oss-120b/i, /qwen/i, /gpt-oss-20b/i, /llama/i];
  for (const pattern of order) {
    const match = chat.find((id) => pattern.test(id));
    if (match) return match;
  }
  return chat[0] ?? null;
}

/** Gemini: stay on the Flash family, which is what the free tier covers. Never pick a Pro model. */
function chooseGemini(available: string[], preferred: string): string | null {
  const ids = available.map((id) => id.replace(/^models\//, ""));
  if (ids.includes(preferred)) return preferred;
  const flash = ids.filter((id) => /^gemini-[\d.]+-flash(-lite)?$/i.test(id));
  const version = (id: string) => Number(/gemini-([\d.]+)-/.exec(id)?.[1] ?? 0);
  const newestFirst = (a: string, b: string) => version(b) - version(a);
  return flash.filter((id) => !/lite/i.test(id)).sort(newestFirst)[0] ?? flash.sort(newestFirst)[0] ?? null;
}

const SPECS: ProviderSpec[] = [
  {
    id: "groq",
    label: "Groq",
    keyEnv: "GROQ_API_KEY",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    keysUrl: "https://console.groq.com/keys",
    // On Groq only some models take images; the text models (gpt-oss, llama-3.x) do not.
    sees: (model) => /llama-4|scout|maverick|vision|llava/i.test(model),
    choose: chooseGroq,
  },
  {
    id: "gemini",
    label: "Google Gemini",
    keyEnv: "GEMINI_API_KEY",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-flash-latest",
    keysUrl: "https://aistudio.google.com/apikey",
    sees: () => true,
    caution:
      "A Gemini key belongs to a Google Cloud project that AI Studio creates for you. Use a personal Google account, and do not turn on billing.",
    choose: chooseGemini,
  },
  {
    id: "mistral",
    label: "Mistral",
    keyEnv: "MISTRAL_API_KEY",
    baseUrl: "https://api.mistral.ai/v1",
    model: "mistral-small-latest",
    keysUrl: "https://console.mistral.ai/api-keys",
    sees: (model) => /small|medium|large|pixtral/i.test(model),
    caution: "On Mistral's free plan, requests may be used to train their models.",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    keyEnv: "OPENROUTER_API_KEY",
    baseUrl: "https://openrouter.ai/api/v1",
    // The free router only ever uses free models. No discovery: the catalogue includes paid ones.
    model: "openrouter/free",
    keysUrl: "https://openrouter.ai/keys",
    sees: () => true,
  },
];

/** Returns pre-written text. Makes no network calls and needs no API key. */
const mockProvider: LLMProvider = {
  id: "mock",
  label: "Mock provider",
  live: false,
  async complete(request) {
    return { text: request.mockResponse, simulated: true };
  },
};

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */

const env = (name: string) => process.env[name]?.trim() ?? "";

interface Link {
  spec: ProviderSpec;
  apiKey: string;
  baseUrl: string;
  model: string;
  /** Set when discovery had to pick a model other than the default. */
  note?: string;
}

/**
 * NEWUS_LLM_PROVIDER = auto (default) | mock | one of the provider ids.
 * - auto: every provider with a key is used, in the order listed above.
 * - a provider id: that one goes first; the others with keys stay as backups.
 * - mock: no AI model is called, even if keys are set.
 */
function readConfig(): { requested: string; specs: ProviderSpec[]; problem?: string } {
  const requested = env("NEWUS_LLM_PROVIDER").toLowerCase() || "auto";
  if (requested === "mock") return { requested, specs: [] };

  const withKeys = SPECS.filter((spec) => env(spec.keyEnv));
  if (requested === "auto") return { requested, specs: withKeys };

  const chosen = SPECS.find((spec) => spec.id === requested);
  if (!chosen) {
    return {
      requested,
      specs: withKeys,
      problem: `"${requested}" is not a known provider (use auto, mock, ${SPECS.map((spec) => spec.id).join(", ")}).`,
    };
  }
  if (!env(chosen.keyEnv)) {
    return { requested, specs: withKeys, problem: `${chosen.label} is requested but ${chosen.keyEnv} is not set.` };
  }
  return { requested, specs: [chosen, ...withKeys.filter((spec) => spec !== chosen)] };
}

const modelChoices = new Map<string, Promise<{ model: string; note?: string }>>();

/**
 * Asks the provider which models this key can use and lets the spec choose one.
 * Remembered for the life of the server process. Listing models costs no tokens.
 */
function discoverModel(spec: ProviderSpec, baseUrl: string, apiKey: string): Promise<{ model: string; note?: string }> {
  const cacheKey = `${spec.id}|${baseUrl}|${apiKey.slice(-6)}`;
  const cached = modelChoices.get(cacheKey);
  if (cached) return cached;

  const choice = (async () => {
    const response = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`model list answered with status ${response.status}`);
    const body = (await response.json()) as { data?: { id?: string; active?: boolean }[] };
    const available = (body.data ?? []).filter((entry) => entry.id && entry.active !== false).map((entry) => entry.id as string);

    const picked = spec.choose?.(available, spec.model) ?? null;
    if (!picked) return { model: spec.model, note: `No suitable ${spec.label} model was found for this key.` };
    return picked === spec.model
      ? { model: picked }
      : { model: picked, note: `${spec.label}: ${spec.model} is not available to this key, so ${picked} is used.` };
  })();

  // If the list cannot be fetched, use the default now and try again on the next request.
  const safe = choice.catch(() => {
    modelChoices.delete(cacheKey);
    return { model: spec.model } as { model: string; note?: string };
  });
  modelChoices.set(cacheKey, safe);
  return safe;
}

async function resolveChain(): Promise<{ links: Link[]; requested: string; problem?: string }> {
  const { requested, specs, problem } = readConfig();

  const links = await Promise.all(
    specs.map(async (spec, index): Promise<Link> => {
      const upper = spec.id.toUpperCase();
      const apiKey = env(spec.keyEnv);
      // <ID>_BASE_URL and <ID>_MODEL override one provider. The NEWUS_LLM_* forms apply to the primary.
      const baseUrl = (env(`${upper}_BASE_URL`) || (index === 0 ? env("NEWUS_LLM_BASE_URL") : "") || spec.baseUrl).replace(/\/$/, "");
      const override = env(`${upper}_MODEL`) || (index === 0 ? env("NEWUS_LLM_MODEL") : "");

      if (override) return { spec, apiKey, baseUrl, model: override };
      if (!spec.choose) return { spec, apiKey, baseUrl, model: spec.model };
      const discovered = await discoverModel(spec, baseUrl, apiKey);
      return { spec, apiKey, baseUrl, model: discovered.model, note: discovered.note };
    }),
  );

  return { links, requested, problem };
}

/* ------------------------------------------------------------------ */
/* Calling a provider                                                  */
/* ------------------------------------------------------------------ */

interface ChatCompletionResponse {
  model?: string;
  choices?: { message?: { content?: string | null } }[];
  error?: { message?: string } | string;
}

const REQUEST_TIMEOUT_MS = 25_000;
const COOLDOWN_MS = 60_000;

/** Providers that just reported a rate limit are skipped until this time, to save a wasted call. */
const coolingUntil = new Map<string, number>();

class ProviderError extends Error {
  constructor(
    message: string,
    readonly rateLimited: boolean,
  ) {
    super(message);
  }
}

async function callProvider(link: Link, request: CompletionRequest): Promise<{ text: string; model: string }> {
  const { spec, apiKey, baseUrl, model } = link;
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: request.temperature ?? 0.4,
        max_tokens: request.maxTokens ?? 1600,
        messages: [
          { role: "system", content: request.system },
          {
            role: "user",
            content: request.image
              ? [
                  { type: "text", text: request.prompt },
                  { type: "image_url", image_url: { url: request.image } },
                ]
              : request.prompt,
          },
        ],
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    throw new ProviderError(
      timedOut ? `${spec.label} did not answer within ${REQUEST_TIMEOUT_MS / 1000} seconds` : `${spec.label} could not be reached`,
      false,
    );
  }

  // Gemini wraps its reply in an array on some errors, so read defensively.
  const raw = (await response.json().catch(() => null)) as ChatCompletionResponse | ChatCompletionResponse[] | null;
  const data = Array.isArray(raw) ? raw[0] : raw;

  if (!response.ok) {
    const message = typeof data?.error === "string" ? data.error : data?.error?.message;
    throw new ProviderError(
      `${spec.label} answered with status ${response.status}${message ? `: ${message.slice(0, 140)}` : ""}`,
      response.status === 429,
    );
  }
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new ProviderError(`${spec.label} returned an empty answer`, false);
  return { text, model: data?.model?.replace(/^models\//, "") ?? model };
}

/**
 * One provider made of several: tries each in order and returns the first answer.
 * If every provider fails, the template text is returned and flagged, so a run
 * never breaks because the models were unavailable.
 */
function createChainProvider(links: Link[]): LLMProvider {
  const primary = links[0];
  return {
    id: primary.spec.id,
    label: primary.spec.label,
    live: true,
    model: primary.model,
    async complete(request): Promise<CompletionResult> {
      const failures: string[] = [];
      // A picture can only go to a provider whose model reads images.
      const candidates = request.image ? links.filter((link) => link.spec.sees(link.model)) : links;
      if (candidates.length === 0) {
        return {
          text: request.mockResponse,
          simulated: true,
          fallbackReason: "none of the connected AI providers can read images (a Google Gemini key adds this)",
        };
      }
      for (const link of candidates) {
        if ((coolingUntil.get(link.spec.id) ?? 0) > Date.now()) {
          failures.push(`${link.spec.label} is resting after a rate limit`);
          continue;
        }
        try {
          const answer = await callProvider(link, request);
          // Say so when a backup answered, so it is visible in the activity log.
          return {
            text: answer.text,
            simulated: false,
            model: link === primary ? answer.model : `${answer.model} (${link.spec.label}, backup)`,
          };
        } catch (error) {
          if (error instanceof ProviderError && error.rateLimited) coolingUntil.set(link.spec.id, Date.now() + COOLDOWN_MS);
          failures.push(error instanceof Error ? error.message : "unknown error");
        }
      }
      return { text: request.mockResponse, simulated: true, fallbackReason: failures.join("; ") };
    },
  };
}

/** Single place where a provider is chosen. */
export async function getProvider(): Promise<LLMProvider> {
  const { links } = await resolveChain();
  return links.length ? createChainProvider(links) : mockProvider;
}

/* ------------------------------------------------------------------ */
/* Status, for the Settings page                                       */
/* ------------------------------------------------------------------ */

export interface ProviderEntry {
  id: string;
  label: string;
  keyEnv: string;
  keysUrl: string;
  caution?: string;
  /** Whether a key is present. The key itself never leaves the server. */
  hasKey: boolean;
  /** "primary" answers first, "backup" takes over on failure, "off" has no key or is not in use. */
  role: "primary" | "backup" | "off";
  model?: string;
}

export interface ProviderStatus {
  /** What the app is actually using right now. */
  active: { id: string; label: string; live: boolean; model?: string };
  /** What NEWUS_LLM_PROVIDER asks for. */
  requested: string;
  providers: ProviderEntry[];
  /** Whether the Research agent can search the web (a search key is set). */
  webSearch: boolean;
  /** Whether any connected provider can look at pictures. */
  vision: boolean;
  note: string;
}

export async function getProviderStatus(): Promise<ProviderStatus> {
  const { links, requested, problem } = await resolveChain();
  const provider = links.length ? createChainProvider(links) : mockProvider;

  const providers: ProviderEntry[] = SPECS.map((spec) => {
    const position = links.findIndex((link) => link.spec === spec);
    return {
      id: spec.id,
      label: spec.label,
      keyEnv: spec.keyEnv,
      keysUrl: spec.keysUrl,
      caution: spec.caution,
      hasKey: Boolean(env(spec.keyEnv)),
      role: position === 0 ? "primary" : position > 0 ? "backup" : "off",
      model: position >= 0 ? links[position].model : undefined,
    };
  });

  const parts: string[] = [];
  if (links.length) {
    parts.push(
      `Live mode: planning, research summaries and writing use ${provider.label} (${provider.model}). Data analysis is still computed by code.`,
    );
    if (links.length > 1) {
      parts.push(`Backup if it fails or is rate limited: ${links.slice(1).map((link) => link.spec.label).join(", then ")}.`);
    }
  } else if (requested === "mock") {
    parts.push("Mock mode is selected. No API key is used and no external calls are made.");
  } else {
    parts.push("No API key is set on the server, so mock mode is used and no external calls are made.");
  }
  if (problem) parts.push(problem);
  for (const link of links) if (link.note) parts.push(link.note);

  return {
    active: { id: provider.id, label: provider.label, live: provider.live, model: provider.model },
    requested,
    providers,
    webSearch: Boolean(env("TAVILY_API_KEY")) && env("NEWUS_WEB_SEARCH").toLowerCase() !== "off",
    vision: links.some((link) => link.spec.sees(link.model)),
    note: parts.join(" "),
  };
}
