// Provider-independent contract. Agents only ever talk to this interface, so swapping
// the mock for Groq or OpenRouter later does not touch agent code.

export interface CompletionRequest {
  system: string;
  prompt: string;
  /** Text the mock provider returns in place of a real model response. */
  mockResponse: string;
}

export interface CompletionResult {
  text: string;
  /** True when the text came from a template instead of an AI model. */
  simulated: boolean;
}

export interface LLMProvider {
  id: string;
  label: string;
  /** True when this provider calls a real model. */
  live: boolean;
  complete(request: CompletionRequest): Promise<CompletionResult>;
}
