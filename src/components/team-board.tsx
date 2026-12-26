"use client";

import { useSyncExternalStore } from "react";
import { AGENTS, type AgentInfo } from "@/lib/agents/catalog";
import type { AgentId, RunRecord } from "@/lib/orchestrator/types";
import { formatDuration, type RunView, type StepView, type Tone } from "@/lib/orchestrator/view";
import { voiceStore } from "@/lib/voice";
import { Avatar } from "./characters";
import { statusLine } from "./run-panels";
import { Badge, StatusBadge } from "./ui";

type RowState = "standby" | "queued" | "working" | "done" | "failed" | "skipped";

const STATE_LABEL: Record<RowState, string> = {
  standby: "Standby",
  queued: "Queued",
  working: "Working",
  done: "Done",
  failed: "Failed",
  skipped: "Not needed",
};

const STATE_TONE: Record<RowState, Tone> = {
  standby: "neutral",
  queued: "neutral",
  working: "active",
  done: "success",
  failed: "error",
  skipped: "neutral",
};

function rowState(step: StepView | undefined, planned: boolean): RowState {
  if (!step) return planned ? "skipped" : "standby";
  return ({ pending: "queued", running: "working", completed: "done", failed: "failed" } as const)[step.status];
}

function AgentRow({
  agent,
  step,
  order,
  planned,
  manual,
  picked,
  locked,
  onToggle,
}: {
  agent: AgentInfo;
  step: StepView | undefined;
  order: number | null;
  planned: boolean;
  manual: boolean;
  picked: boolean;
  locked: boolean;
  onToggle(): void;
}) {
  const state = rowState(step, planned);
  const talking = useSyncExternalStore(voiceStore.subscribe, voiceStore.getSnapshot, voiceStore.getServerSnapshot).speaker === agent.id;
  const engaged = state === "queued" || state === "working" || state === "done";
  const lastTool = step?.tools[step.tools.length - 1];
  // Before a run, a ticked agent in manual mode is highlighted so the selection is visible.
  const highlighted = engaged || (manual && picked && !planned);

  let detail: string;
  if (state === "working") detail = `→ ${lastTool ? lastTool.tool : "starting"}`;
  else if (state === "done" && step) {
    detail = `${step.tools.length} tool ${step.tools.length === 1 ? "call" : "calls"}${
      step.durationMs !== undefined ? ` · ${formatDuration(step.durationMs)}` : ""
    }`;
  } else if (state === "failed") detail = step?.error ?? "Could not complete its step";
  else if (state === "queued") detail = "Waiting for its turn";
  else if (state === "skipped") detail = "Not used this time";
  else detail = agent.persona.trait;

  return (
    <li
      className={`flex items-center gap-3 rounded-xl border p-2.5 transition duration-500 ${state === "skipped" ? "opacity-45" : ""}`}
      style={{
        borderColor: highlighted ? `color-mix(in srgb, ${agent.accent} 55%, transparent)` : "var(--color-line)",
        backgroundImage: highlighted
          ? `linear-gradient(120deg, color-mix(in srgb, ${agent.accent} 14%, transparent), transparent 70%)`
          : undefined,
        boxShadow: state === "working" ? `0 0 26px -10px ${agent.accent}` : undefined,
      }}
    >
      <span className="relative shrink-0">
        <Avatar
          who={agent.id}
          color={agent.accent}
          lively={state === "working" || talking}
          expression={talking ? "happy" : state === "working" ? "thinking" : state === "done" ? "happy" : state === "failed" ? "worried" : "neutral"}
          className="size-12"
        />
        {order ? (
          <span
            className="absolute -right-1.5 -top-1.5 grid size-[1.1rem] place-items-center rounded-full text-[0.6rem] font-bold text-ink-950"
            style={{ backgroundColor: agent.accent }}
            aria-label={`Step ${order}`}
          >
            {order}
          </span>
        ) : null}
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-snow">
          {agent.persona.name} <span className="font-normal text-fog">· {agent.name.replace(" Agent", "")}</span>
        </p>
        <p className={`truncate text-xs ${state === "working" ? "font-mono text-cyan-200" : state === "failed" ? "text-rose-200" : "text-fog"}`}>
          {detail}
        </p>
      </div>

      {manual ? (
        <label className={`flex shrink-0 items-center gap-1.5 text-xs ${locked ? "text-fog" : "cursor-pointer text-mist"}`}>
          <input type="checkbox" checked={picked} disabled={locked} onChange={onToggle} className="size-4 accent-violet-500" />
          <span className="sr-only">Include {agent.persona.name}</span>
        </label>
      ) : (
        <span className="shrink-0">
          <Badge tone={STATE_TONE[state]}>{STATE_LABEL[state]}</Badge>
        </span>
      )}
    </li>
  );
}

/** The orchestrator and all five agents, always visible, showing who is doing what. */
export function TeamBoard({
  run,
  view,
  manual,
  picked,
  locked,
  onManualChange,
  onToggle,
}: {
  run: RunRecord | null;
  view: RunView;
  manual: boolean;
  picked: AgentId[];
  /** True while a task is running, when the selection cannot be changed. */
  locked: boolean;
  onManualChange(manual: boolean): void;
  onToggle(agentId: AgentId): void;
}) {
  const busy = view.phase === "planning" || view.phase === "working";
  const planned = view.plan !== null;

  const modeButton = (value: boolean, label: string) => (
    <button
      type="button"
      aria-pressed={manual === value}
      disabled={locked}
      onClick={() => onManualChange(value)}
      className={`flex-1 rounded-full px-3 py-2.5 text-xs font-medium transition disabled:cursor-not-allowed sm:py-1.5 ${
        manual === value ? "bg-ink-700 text-snow" : "text-fog hover:text-snow"
      }`}
    >
      {label}
    </button>
  );

  return (
    <section className="rounded-2xl border border-line bg-ink-900/70 p-4 backdrop-blur-sm" aria-label="Agent team">
      <div className="flex items-start gap-3">
        <Avatar
          who="newus"
          lively={view.phase === "planning"}
          expression={
            view.phase === "planning" || view.phase === "working"
              ? "thinking"
              : view.phase === "done"
                ? "happy"
                : view.phase === "failed" || view.phase === "partial"
                  ? "worried"
                  : "neutral"
          }
          className="size-14"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-snow">The team</h2>
            {run ? <StatusBadge status={run.status} /> : <Badge>Idle</Badge>}
          </div>
          <p className="mt-0.5 text-xs leading-5 text-fog" aria-live="polite">
            {statusLine(view)}
          </p>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label="Execution progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={view.progress}
        className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-ink-800"
      >
        <div className="bg-accent-gradient h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${view.progress}%` }} />
        {busy ? <div className="animate-sweep absolute inset-y-0 w-1/3 bg-white/20 blur-sm" aria-hidden="true" /> : null}
      </div>

      <div className="mt-3 flex rounded-full border border-line bg-ink-850 p-0.5" role="group" aria-label="How agents are chosen">
        {modeButton(false, "Auto")}
        {modeButton(true, "Choose agents")}
      </div>

      <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
        {AGENTS.map((agent) => {
          const step = view.steps.find((entry) => entry.agentId === agent.id);
          return (
            <AgentRow
              key={agent.id}
              agent={agent}
              step={step}
              order={step ? view.steps.indexOf(step) + 1 : null}
              planned={planned}
              manual={manual}
              picked={picked.includes(agent.id)}
              locked={locked}
              onToggle={() => onToggle(agent.id)}
            />
          );
        })}
      </ul>

      <p className="mt-3 text-xs leading-5 text-fog">
        {view.plan
          ? view.plan.reasoning
          : manual
            ? "Tick the agents you want. Research is still added when nobody supplies material, and Report when several agents contribute."
            : "The orchestrator picks the agents each message needs. Conversation needs none; a task with data and writing uses several."}
      </p>
    </section>
  );
}
