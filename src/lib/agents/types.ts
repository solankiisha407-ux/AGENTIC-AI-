import type { AgentResult, Upload } from "@/lib/tools/types";

/** What the orchestrator gives an agent when it delegates a step. */
export interface AgentContext {
  /** The user's original task. */
  task: string;
  /** A short title derived from the task. */
  title: string;
  /** The sub-task assigned to this agent. */
  instruction: string;
  /** A web search query chosen by the planner, when the task needs information from the web. */
  search?: string;
  /** Results from agents that already finished. */
  previous: AgentResult[];
  /** The file attached to this message, if any (name and size only; tools read the rows). */
  upload?: Pick<Upload, "name" | "totalRows">;
  /** True when the user sent a picture with this message. */
  hasImage?: boolean;
  /** True when a real AI model is connected. */
  live: boolean;
  /** Runs one of this agent's tools. Calling a tool the agent does not own throws. */
  callTool<T>(name: string, input?: Record<string, unknown>): Promise<T>;
}

export type AgentOutput = Omit<AgentResult, "agentId">;

export type AgentRunner = (ctx: AgentContext) => Promise<AgentOutput>;
