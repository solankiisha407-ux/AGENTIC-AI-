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
            max_tokens: request.maxTokens ?? 900,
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
export function getProvider(): LLMProvider {
  const { keys, chosen } = readConfig();
  if (!chosen) return mockProvider;
  const defaults = DEFAULTS[chosen];
  return createChatProvider({
    id: chosen,
    label: defaults.label,
    baseUrl: process.env.NEWUS_LLM_BASE_URL?.trim() || defaults.baseUrl,
    apiKey: keys[chosen],
    model: process.env.NEWUS_LLM_MODEL?.trim() || defaults.model,
  });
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

export function getProviderStatus(): ProviderStatus {
  const { requested, keys, chosen } = readConfig();
  const provider = getProvider();

  let note: string;
  if (chosen) {
    note = `Live mode: planning, research summaries and writing use ${provider.label} (${provider.model}). Data analysis is still computed by code.`;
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
