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
  /** For the Research agent: what to look up on the web, when the task needs current information. */
  search?: string;
}

export interface Plan {
  objective: string;
  reasoning: string;
  /** Empty when the orchestrator answers by itself (see directReply). */
  steps: PlanStep[];
  /** Set for greetings, small talk and questions about NEWUS: the orchestrator's own answer. */
  directReply?: string;
  directOrigin?: Origin;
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
        /** Short findings shown in the agent's chat bubble. Missing on older saved runs. */
        highlights?: string[];
        /** Missing on runs saved before live mode existed; `simulated` covers those. */
        origin?: Origin;
        simulated: boolean;
        durationMs: number;
      }
    | { type: "agent_failed"; stepId: string; agentId: AgentId; error: string }
    | { type: "run_completed"; status: "completed" | "partial"; output: string; durationMs: number; origin?: Origin }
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
  /** Name of the file attached to this message, if any. */
  fileName?: string;
  /** A small preview of the picture sent with this message, if any. The full picture is not kept. */
  imageThumb?: string;
}

/** One earlier exchange in the conversation, sent by the browser so the server stays stateless. */
export interface HistoryTurn {
  task: string;
  reply: string;
}

export const HISTORY_LIMITS = { turns: 6, taskChars: 500, replyChars: 1800 } as const;

/** Earlier exchanges written out for a model prompt, oldest first. Empty string when there are none. */
export function formatHistory(history: HistoryTurn[]): string {
  if (history.length === 0) return "";
  return history.map((turn) => `User: ${turn.task}\nNEWUS: ${turn.reply}`).join("\n\n");
}

/** A file the user attached, sent as CSV text. Excel workbooks are converted to CSV in the browser first. */
export interface AttachedFile {
  name: string;
  text: string;
}

/** A picture pasted or attached to one message, already shrunk by the browser. */
export interface AttachedImage {
  name: string;
  /** "data:image/jpeg;base64,…" */
  dataUrl: string;
}

export const IMAGE_LIMITS = { dataUrlChars: 2_000_000, longestSide: 1280, originalBytes: 20_000_000 } as const;

export const FILE_LIMITS = { chars: 1_000_000, workbookBytes: 5_000_000, rows: 5000, columns: 40, nameChars: 120 } as const;

export interface RunRequest {
  task: string;
  /** Demo switch: make the first tool call fail once to show the retry path. */
  simulateFailure?: boolean;
  pace?: "fast" | "normal";
  /** Agents the user picked by hand. Empty or missing means the orchestrator decides. */
  agents?: AgentId[];
  /** Earlier exchanges in this conversation, oldest first. */
  history?: HistoryTurn[];
  /** A CSV file for the Data Analyst to work on in place of the sample data. */
  file?: AttachedFile;
  /** A picture for this one message. */
  image?: AttachedImage;
}
