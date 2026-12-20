// Provider-independent contract. Agents only ever talk to this interface, so the
// mock, Groq and OpenRouter are interchangeable without touching agent code.

/**
 * Where a piece of content came from:
 * - "computed":  real code ran on the sample data
 * - "ai":        written by an AI model
 * - "simulated": a template standing in for an AI model (mock mode, or a failed model call)
 */
export type Origin = "computed" | "ai" | "simulated";

export interface CompletionRequest {
  system: string;
  prompt: string;
  /** Text returned in mock mode, and used as a fallback if a live model call fails. */
  mockResponse: string;
  maxTokens?: number;
  temperature?: number;
  /** A picture for the model to look at, as a data URL. Only providers that can read images are tried. */
  image?: string;
}

export interface CompletionResult {
  text: string;
  /** True when the text came from a template instead of an AI model. */
  simulated: boolean;
  /** The model that answered, when one did. */
  model?: string;
  /** Why the template was used although a live provider is configured. */
  fallbackReason?: string;
}

export interface LLMProvider {
  id: string;
  label: string;
  /** True when this provider calls a real model. */
  live: boolean;
  model?: string;
  complete(request: CompletionRequest): Promise<CompletionResult>;
}
