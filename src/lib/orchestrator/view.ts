// Turns a run's raw event list into the shapes the interface displays.
import { AGENT_BY_ID, whoIs } from "@/lib/agents/catalog";
import type { AgentId, Origin, Plan, RunEvent, RunRecord } from "./types";

export interface ToolCallView {
  tool: string;
  input: string;
  status: "running" | "ok" | "error";
  summary?: string;
  durationMs?: number;
}

export interface StepView {
  id: string;
  agentId: AgentId;
  instruction: string;
  reason: string;
  status: "pending" | "running" | "completed" | "failed";
  attempts: number;
  tools: ToolCallView[];
  output?: string;
  highlights?: string[];
  origin?: Origin;
  durationMs?: number;
  error?: string;
}

export type Phase = "idle" | "planning" | "working" | "done" | "partial" | "failed" | "cancelled";

export interface RunView {
  phase: Phase;
  plan: Plan | null;
  steps: StepView[];
  active?: StepView;
  /** 0 to 100. */
  progress: number;
  toolCalls: number;
  retries: number;
  /** Overall label for the run: AI text outranks template text, which outranks computed. */
  origin: Origin;
  durationMs?: number;
  provider?: string;
}

export const EMPTY_VIEW: RunView = {
  phase: "idle",
  plan: null,
  steps: [],
  progress: 0,
  toolCalls: 0,
  retries: 0,
  origin: "computed",
};

export function buildRunView(run: RunRecord | null): RunView {
  if (!run) return EMPTY_VIEW;

  let plan: Plan | null = null;
  let steps: StepView[] = [];
  let provider: string | undefined;
  let toolCalls = 0;
  let retries = 0;
  let directOrigin: Origin | undefined;
  const find = (stepId: string) => steps.find((step) => step.id === stepId);

  for (const event of run.events) {
    switch (event.type) {
      case "run_started":
        provider = event.provider;
        break;
      case "plan_created":
        plan = event.plan;
        steps = event.plan.steps.map((step) => ({ ...step, status: "pending", attempts: 0, tools: [] }));
        break;
      case "agent_started": {
        const step = find(event.stepId);
        if (step) {
          step.status = "running";
          step.attempts = event.attempt;
        }
        break;
      }
      case "tool_called":
        toolCalls++;
        find(event.stepId)?.tools.push({ tool: event.tool, input: event.input, status: "running" });
        break;
      case "tool_result": {
        const call = find(event.stepId)?.tools.findLast((tool) => tool.tool === event.tool && tool.status === "running");
        if (call) {
          call.status = event.ok ? "ok" : "error";
          call.summary = event.summary;
          call.durationMs = event.durationMs;
        }
        break;
      }
      case "agent_retry":
        retries++;
        break;
      case "run_completed":
        directOrigin = event.origin;
        break;
      case "agent_completed": {
        const step = find(event.stepId);
        if (step) {
          step.status = "completed";
          step.output = event.output;
          step.highlights = event.highlights;
          step.origin = event.origin ?? (event.simulated ? "simulated" : "computed");
          step.durationMs = event.durationMs;
        }
        break;
      }
      case "agent_failed": {
        const step = find(event.stepId);
        if (step) {
          step.status = "failed";
          step.error = event.error;
        }
        break;
      }
    }
  }

  const phase: Phase =
    run.status === "running" ? (plan ? "working" : "planning") : run.status === "completed" ? "done" : run.status;

  const active = steps.find((step) => step.status === "running");
  let progress = 0;
  if (phase === "done" || phase === "partial") {
    progress = 100;
  } else if (plan && steps.length) {
    const finished = steps.filter((step) => step.status === "completed" || step.status === "failed").length;
    const expectedTools = active ? AGENT_BY_ID[active.agentId].tools.length : 1;
    const partial = active
      ? Math.min(active.tools.filter((tool) => tool.status === "ok").length / expectedTools, 0.9)
      : 0;
    progress = Math.round(12 + (88 * (finished + partial)) / steps.length);
  } else if (run.status === "running") {
    progress = 5;
  }

  return {
    phase,
    plan,
    steps,
    active,
    progress,
    toolCalls,
    retries,
    origin: directOrigin
      ? directOrigin
      : steps.some((step) => step.origin === "ai")
      ? "ai"
      : steps.some((step) => step.origin === "simulated")
        ? "simulated"
        : "computed",
    durationMs: run.finishedAt ? run.finishedAt - run.startedAt : undefined,
    provider,
  };
}

export type Tone = "neutral" | "active" | "success" | "warn" | "error";

export interface EventLine {
  label: string;
  title: string;
  detail?: string;
  tone: Tone;
  agentId?: AgentId;
}

/** One human-readable line per event, used by the timeline and the logs page. */
export function describeEvent(event: RunEvent): EventLine {
  switch (event.type) {
    case "run_started":
      return { label: "Run", title: "Task received", detail: `${event.provider} · ${event.mode} mode`, tone: "neutral" };
    case "plan_created":
      if (event.plan.steps.length === 0) {
        return { label: "Plan", title: "Orchestrator answered by itself", detail: "Conversation, so no agent was needed", tone: "active" };
      }
      return {
        label: "Plan",
        title: `Orchestrator selected ${event.plan.steps.length} ${event.plan.steps.length === 1 ? "agent" : "agents"}`,
        detail: event.plan.steps.map((step) => whoIs(AGENT_BY_ID[step.agentId])).join(" → "),
        tone: "active",
      };
    case "agent_started":
      return {
        label: "Agent",
        title: `${whoIs(AGENT_BY_ID[event.agentId])} started${event.attempt > 1 ? ` (attempt ${event.attempt})` : ""}`,
        detail: event.instruction,
        tone: "active",
        agentId: event.agentId,
      };
    case "tool_called":
      return { label: "Tool", title: `Called ${event.tool}`, detail: event.input, tone: "neutral", agentId: event.agentId };
    case "tool_result":
      return {
        label: "Tool",
        title: event.ok ? `${event.tool} returned` : `${event.tool} failed`,
        detail: event.summary,
        tone: event.ok ? "success" : "error",
        agentId: event.agentId,
      };
    case "agent_retry":
      return {
        label: "Retry",
        title: `Retrying ${whoIs(AGENT_BY_ID[event.agentId])}`,
        detail: `Attempt ${event.nextAttempt} after: ${event.error}`,
        tone: "warn",
        agentId: event.agentId,
      };
    case "agent_completed":
      return {
        label: "Agent",
        title: `${whoIs(AGENT_BY_ID[event.agentId])} finished`,
        detail: `${formatDuration(event.durationMs)}${
          { ai: " · includes AI-written text", simulated: " · includes simulated text", computed: " · computed from sample data" }[
            event.origin ?? (event.simulated ? "simulated" : "computed")
          ]
        }`,
        tone: "success",
        agentId: event.agentId,
      };
    case "agent_failed":
      return {
        label: "Agent",
        title: `${whoIs(AGENT_BY_ID[event.agentId])} failed`,
        detail: event.error,
        tone: "error",
        agentId: event.agentId,
      };
    case "run_completed":
      return {
        label: "Run",
        title: event.status === "completed" ? "Final response ready" : "Finished with a partial result",
        detail: `Total time ${formatDuration(event.durationMs)}`,
        tone: event.status === "completed" ? "success" : "warn",
      };
    case "run_failed":
      return { label: "Run", title: "Run failed", detail: event.error, tone: "error" };
  }
}

export function formatDuration(ms: number): string {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export function formatClock(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function formatDateTime(at: number): string {
  return new Date(at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export const STATUS_LABEL: Record<RunRecord["status"], string> = {
  running: "Running",
  completed: "Completed",
  partial: "Partial",
  failed: "Failed",
  cancelled: "Stopped",
};
