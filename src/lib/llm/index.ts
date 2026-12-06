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

export interface ProviderStatus {
  /** What the app is actually using right now. */
  active: { id: string; label: string; live: boolean };
  /** What NEWUS_LLM_PROVIDER asks for. */
  requested: string;
  /** Whether a key is present. The key itself never leaves the server. */
  keys: { groq: boolean; openrouter: boolean };
  note: string;
}

/**
 * Single place where a provider is chosen. Version 1 ships the mock only; a Groq or
 * OpenRouter implementation of LLMProvider plugs in here and nowhere else.
 */
export function getProvider(): LLMProvider {
  return mockProvider;
}

export function getProviderStatus(): ProviderStatus {
  const requested = (process.env.NEWUS_LLM_PROVIDER ?? "mock").toLowerCase();
  return {
    active: { id: mockProvider.id, label: mockProvider.label, live: false },
    requested,
    keys: {
      groq: Boolean(process.env.GROQ_API_KEY),
      openrouter: Boolean(process.env.OPENROUTER_API_KEY),
    },
    note:
      requested === "mock"
        ? "Mock mode is active. No API key is needed and no external calls are made."
        : `"${requested}" is requested, but live providers are not connected in this version, so mock mode is used.`,
  };
}
