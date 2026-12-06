// Shared types for the orchestration engine. Safe to import from both server and client code.
import type { Origin } from "@/lib/llm/types";

export type { Origin };

export type AgentId = "research" | "analyst" | "marketing" | "writer" | "report";

export type ExecutionMode = "mock" | "live";

export interface PlanStep {
  id: string;
  agentId: AgentId;
  /** The sub-task the orchestrator hands to this agent. */
  instruction: string;
  /** Why the orchestrator selected this agent. */
  reason: string;
}

export interface Plan {
  objective: string;
  reasoning: string;
  steps: PlanStep[];
}

interface EventBase {
  /** Server timestamp in milliseconds. */
  at: number;
}

/** Everything the server streams to the browser while a task runs. */
export type RunEvent = EventBase &
  (
    | { type: "run_started"; runId: string; task: string; mode: ExecutionMode; provider: string }
    | { type: "plan_created"; plan: Plan }
    | { type: "agent_started"; stepId: string; agentId: AgentId; instruction: string; attempt: number }
    | { type: "tool_called"; stepId: string; agentId: AgentId; tool: string; input: string }
    | {
        type: "tool_result";
        stepId: string;
        agentId: AgentId;
        tool: string;
        ok: boolean;
        summary: string;
        durationMs: number;
      }
    | { type: "agent_retry"; stepId: string; agentId: AgentId; error: string; nextAttempt: number }
    | {
        type: "agent_completed";
        stepId: string;
        agentId: AgentId;
        output: string;
        /** Missing on runs saved before live mode existed; `simulated` covers those. */
        origin?: Origin;
        simulated: boolean;
        durationMs: number;
      }
    | { type: "agent_failed"; stepId: string; agentId: AgentId; error: string }
    | { type: "run_completed"; status: "completed" | "partial"; output: string; durationMs: number }
    | { type: "run_failed"; error: string }
  );

export type RunStatus = "running" | "completed" | "partial" | "failed" | "cancelled";

/** A run as the browser stores it (current run and history). */
export interface RunRecord {
  id: string;
  task: string;
  mode: ExecutionMode;
  startedAt: number;
  finishedAt?: number;
  status: RunStatus;
  events: RunEvent[];
  output?: string;
  error?: string;
}

export interface RunRequest {
  task: string;
  /** Demo switch: make the first tool call fail once to show the retry path. */
  simulateFailure?: boolean;
  pace?: "fast" | "normal";
  /** Agents the user picked by hand. Empty or missing means the orchestrator decides. */
  agents?: AgentId[];
}
