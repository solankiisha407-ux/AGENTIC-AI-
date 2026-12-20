import type { LLMProvider, Origin } from "@/lib/llm/types";
import type { AgentId, HistoryTurn } from "@/lib/orchestrator/types";

/** What an agent hands back to the orchestrator. */
export interface AgentResult {
  agentId: AgentId;
  title: string;
  /** Markdown body. Uses ### headings only, so it can be nested inside a report. */
  output: string;
  /** Short findings that later agents reuse. */
  highlights: string[];
  /** Whether the output was computed, written by an AI model, or simulated with a template. */
  origin: Origin;
}

/** A parsed file the user attached. */
export interface Upload {
  name: string;
  columns: string[];
  rows: Record<string, string>[];
  /** Rows in the original file; larger than rows.length when the file was cut to the limit. */
  totalRows: number;
}

/** Shared state a tool can read while it runs. */
export interface ToolEnv {
  task: string;
  /** The sub-task the orchestrator gave the agent that is calling the tool. */
  instruction: string;
  previous: AgentResult[];
  /** Earlier exchanges in the conversation, oldest first. */
  history: HistoryTurn[];
  /** Present when the user attached a file to this message. */
  upload?: Upload;
  /** A picture sent with this message, as a data URL. */
  image?: string;
  llm: LLMProvider;
}

export interface ToolOutput<T = unknown> {
  /** One line shown in the activity timeline. */
  summary: string;
  data: T;
}

export type ToolImpl = (input: Record<string, unknown>, env: ToolEnv) => Promise<ToolOutput>;

/** A mixed result is labelled by its least certain part: AI text, then template text, then computed. */
export function combineOrigins(origins: Origin[]): Origin {
  if (origins.includes("ai")) return "ai";
  if (origins.includes("simulated")) return "simulated";
  return "computed";
}
