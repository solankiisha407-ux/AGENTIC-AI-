import "server-only";
import type { LLMProvider } from "./types";

/** Returns pre-written text. Makes no network calls and needs no API key. */
const mockProvider: LLMProvider = {
  id: "mock",
  label: "Mock provider",
  live: false,
  async complete(request) {
    return { text: request.mockResponse, simulated: true };
  },
};

interface ChatCompletionResponse {
  model?: string;
  choices?: { message?: { content?: string | null } }[];
  error?: { message?: string };
}

const REQUEST_TIMEOUT_MS = 25_000;

/**
 * Groq and OpenRouter both speak the OpenAI chat-completions format, so one
 * implementation covers both. If a call fails for any reason (rate limit, timeout,
 * bad key) the template text is returned instead and flagged, so a run never
 * breaks because the model was unavailable.
 */
function createChatProvider(options: {
  id: string;
  label: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}): LLMProvider {
  const { id, label, baseUrl, apiKey, model } = options;
  return {
    id,
    label,
    live: true,
    model,
    async complete(request) {
      try {
        const response = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model,
            temperature: request.temperature ?? 0.4,
            max_tokens: request.maxTokens ?? 1600,
            messages: [
              { role: "system", content: request.system },
              { role: "user", content: request.prompt },
            ],
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });

        const data = (await response.json().catch(() => null)) as ChatCompletionResponse | null;
        if (!response.ok) {
          const detail = data?.error?.message ? `: ${data.error.message.slice(0, 140)}` : "";
          throw new Error(`${label} answered with status ${response.status}${detail}`);
        }
        const text = data?.choices?.[0]?.message?.content?.trim();
        if (!text) throw new Error(`${label} returned an empty answer`);
        return { text, simulated: false, model: data?.model ?? model };
      } catch (error) {
        const reason =
          error instanceof Error && error.name === "TimeoutError"
            ? `${label} did not answer within ${REQUEST_TIMEOUT_MS / 1000} seconds`
            : error instanceof Error
              ? error.message
              : "unknown error";
        return { text: request.mockResponse, simulated: true, fallbackReason: reason };
      }
    },
  };
}

const DEFAULTS = {
  groq: { label: "Groq", baseUrl: "https://api.groq.com/openai/v1", model: "llama-3.3-70b-versatile" },
  openrouter: { label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", model: "openrouter/free" },
} as const;

type LiveProviderId = keyof typeof DEFAULTS;

/** Groq models that are not for chat (speech, safety filters and so on). */
const NOT_CHAT = /whisper|guard|safeguard|tts|orpheus|speech|embed|compound/i;

/** Most to least preferred when the default model is not offered to this account. */
const PREFERENCE = [/llama-3\.3-70b/i, /llama.*70b/i, /llama-4/i, /gpt-oss-120b/i, /qwen/i, /gpt-oss-20b/i, /llama/i];

const modelChoices = new Map<string, Promise<{ model: string; note?: string }>>();

/**
 * Groq's model line-up changes and differs between accounts, so instead of trusting
 * a hard-coded name, ask Groq which models this key can use and pick the best one.
 * The answer is remembered for the life of the server process. Listing models costs
 * no tokens. Every Groq model is on the free tier, so any pick is free.
 */
function chooseGroqModel(baseUrl: string, apiKey: string, preferred: string) {
  const cacheKey = `${baseUrl}|${apiKey.slice(-6)}`;
  const cached = modelChoices.get(cacheKey);
  if (cached) return cached;

  const choice = (async () => {
    const response = await fetch(`${baseUrl.replace(/\/$/, "")}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`model list answered with status ${response.status}`);
    const body = (await response.json()) as { data?: { id?: string; active?: boolean }[] };
    const available = (body.data ?? [])
      .filter((entry) => entry.id && entry.active !== false && !NOT_CHAT.test(entry.id))
      .map((entry) => entry.id as string);

    if (available.includes(preferred)) return { model: preferred };
    for (const pattern of PREFERENCE) {
      const match = available.find((id) => pattern.test(id));
      if (match) return { model: match, note: `${preferred} is not available to this key, so ${match} is used instead.` };
    }
    if (available[0]) return { model: available[0], note: `${preferred} is not available to this key, so ${available[0]} is used instead.` };
    return { model: preferred, note: "This Groq key cannot access any chat model. Check the model permissions of the project in the Groq console." };
  })();

  // If the list cannot be fetched, use the default now and try again on the next request.
  const safe = choice.catch(() => {
    modelChoices.delete(cacheKey);
    return { model: preferred } as { model: string; note?: string };
  });
  modelChoices.set(cacheKey, safe);
  return safe;
}

function readConfig() {
  const requested = (process.env.NEWUS_LLM_PROVIDER ?? "auto").trim().toLowerCase() || "auto";
  const keys = {
    groq: process.env.GROQ_API_KEY?.trim() ?? "",
    openrouter: process.env.OPENROUTER_API_KEY?.trim() ?? "",
  };

  let chosen: LiveProviderId | null = null;
  if (requested === "groq" || requested === "openrouter") {
    chosen = keys[requested] ? requested : null;
  } else if (requested === "auto") {
    chosen = keys.groq ? "groq" : keys.openrouter ? "openrouter" : null;
  }
  return { requested, keys, chosen };
}

/**
 * Single place where a provider is chosen.
 * NEWUS_LLM_PROVIDER = auto (default) | groq | openrouter | mock.
 * "auto" uses whichever key is present and falls back to the mock when none is.
 */
export async function getProvider(): Promise<LLMProvider> {
  return (await resolveProvider()).provider;
}

async function resolveProvider(): Promise<{ provider: LLMProvider; modelNote?: string }> {
  const { keys, chosen } = readConfig();
  if (!chosen) return { provider: mockProvider };

  const defaults = DEFAULTS[chosen];
  const baseUrl = process.env.NEWUS_LLM_BASE_URL?.trim() || defaults.baseUrl;
  const override = process.env.NEWUS_LLM_MODEL?.trim();

  let model = override || defaults.model;
  let modelNote: string | undefined;
  // An explicit NEWUS_LLM_MODEL is respected as given. OpenRouter is never auto-switched,
  // because its catalogue includes paid models.
  if (!override && chosen === "groq") {
    const choice = await chooseGroqModel(baseUrl, keys.groq, defaults.model);
    model = choice.model;
    modelNote = choice.note;
  }

  return {
    provider: createChatProvider({ id: chosen, label: defaults.label, baseUrl, apiKey: keys[chosen], model }),
    modelNote,
  };
}

export interface ProviderStatus {
  /** What the app is actually using right now. */
  active: { id: string; label: string; live: boolean; model?: string };
  /** What NEWUS_LLM_PROVIDER asks for. */
  requested: string;
  /** Whether a key is present. The key itself never leaves the server. */
  keys: { groq: boolean; openrouter: boolean };
  note: string;
}

export async function getProviderStatus(): Promise<ProviderStatus> {
  const { requested, keys, chosen } = readConfig();
  const { provider, modelNote } = await resolveProvider();

  let note: string;
  if (chosen) {
    note = `Live mode: planning, research summaries and writing use ${provider.label} (${provider.model}). Data analysis is still computed by code.${modelNote ? ` Note: ${modelNote}` : ""}`;
  } else if (requested === "mock") {
    note = "Mock mode is selected. No API key is used and no external calls are made.";
  } else if (requested === "groq" || requested === "openrouter") {
    note = `"${requested}" is requested but its API key is not set on the server, so mock mode is used.`;
  } else if (requested === "auto") {
    note = "No API key is set on the server, so mock mode is used and no external calls are made.";
  } else {
    note = `"${requested}" is not a known provider (use auto, groq, openrouter or mock), so mock mode is used.`;
  }

  return {
    active: { id: provider.id, label: provider.label, live: provider.live, model: provider.model },
    requested,
    keys: { groq: Boolean(keys.groq), openrouter: Boolean(keys.openrouter) },
    note,
  };
}
