import type { LLMProvider } from "@/lib/llm/types";
import type { AgentId } from "@/lib/orchestrator/types";

/** What an agent hands back to the orchestrator. */
export interface AgentResult {
  agentId: AgentId;
  title: string;
  /** Markdown body. Uses ### headings only, so it can be nested inside a report. */
  output: string;
  /** Short findings that later agents reuse. */
  highlights: string[];
  /** True when any part of the output came from a template instead of real computation or a model. */
  simulated: boolean;
}

/** Shared state a tool can read while it runs. */
export interface ToolEnv {
  task: string;
  previous: AgentResult[];
  llm: LLMProvider;
}

export interface ToolOutput<T = unknown> {
  /** One line shown in the activity timeline. */
  summary: string;
  data: T;
}

export type ToolImpl = (input: Record<string, unknown>, env: ToolEnv) => Promise<ToolOutput>;
