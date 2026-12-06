"use client";

import { AGENTS, type AgentInfo } from "@/lib/agents/catalog";
import type { AgentId, RunRecord } from "@/lib/orchestrator/types";
import { formatDuration, type RunView, type StepView, type Tone } from "@/lib/orchestrator/view";
import { AgentIcon, OrchestratorIcon } from "./icons";
import { statusLine } from "./run-panels";
import { Badge, OriginBadge, StatusBadge } from "./ui";

type CardState = "standby" | "queued" | "working" | "done" | "failed" | "skipped";

const STATE_LABEL: Record<CardState, string> = {
  standby: "Standby",
  queued: "Queued",
  working: "Working",
  done: "Done",
  failed: "Failed",
  skipped: "Not needed",
};

const STATE_TONE: Record<CardState, Tone> = {
  standby: "neutral",
  queued: "neutral",
  working: "active",
  done: "success",
  failed: "error",
  skipped: "neutral",
};

function cardState(step: StepView | undefined, planned: boolean): CardState {
  if (!step) return planned ? "skipped" : "standby";
  return ({ pending: "queued", running: "working", completed: "done", failed: "failed" } as const)[step.status];
}

function AgentCard({
  agent,
  step,
  order,
  planned,
  conversation,
  manual,
  picked,
  locked,
  onToggle,
}: {
  agent: AgentInfo;
  step: StepView | undefined;
  order: number | null;
  planned: boolean;
  /** True when the orchestrator answered by itself and used no agent. */
  conversation: boolean;
  manual: boolean;
  picked: boolean;
  locked: boolean;
  onToggle(): void;
}) {
  const state = cardState(step, planned);
  const engaged = state === "queued" || state === "working" || state === "done";
  const lastTool = step?.tools[step.tools.length - 1];
  // Before a run, a ticked card in manual mode is highlighted so the selection is visible.
  const highlighted = engaged || (manual && picked && !planned);

  return (
    <li
      className={`relative flex flex-col rounded-2xl border bg-ink-900/70 p-4 transition duration-500 ${
        state === "skipped" ? "opacity-45" : ""
      }`}
      style={{
        borderColor: highlighted ? `color-mix(in srgb, ${agent.accent} 55%, transparent)` : "var(--color-line)",
        backgroundImage: highlighted
          ? `linear-gradient(160deg, color-mix(in srgb, ${agent.accent} 13%, transparent), transparent 60%)`
          : undefined,
        boxShadow: state === "working" ? `0 0 34px -10px ${agent.accent}` : undefined,
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={`relative grid size-10 shrink-0 place-items-center rounded-xl ${state === "working" ? "animate-halo" : ""}`}
          style={{ color: agent.accent, backgroundColor: `color-mix(in srgb, ${agent.accent} 16%, transparent)` }}
        >
          <AgentIcon agentId={agent.id} />
          {order ? (
            <span
              className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full text-[0.65rem] font-bold text-ink-950"
              style={{ backgroundColor: agent.accent }}
              aria-label={`Step ${order}`}
            >
              {order}
            </span>
          ) : null}
        </span>

        {manual ? (
          <label className={`flex items-center gap-1.5 text-xs ${locked ? "text-fog" : "cursor-pointer text-mist"}`}>
            <input
              type="checkbox"
              checked={picked}
              disabled={locked}
              onChange={onToggle}
              className="size-4 accent-violet-500"
            />
            Include
          </label>
        ) : (
          <Badge tone={STATE_TONE[state]}>{STATE_LABEL[state]}</Badge>
        )}
      </div>

      <h3 className="mt-3 text-sm font-semibold text-snow">{agent.name}</h3>
      <p className="mt-0.5 text-xs leading-5 text-fog">{agent.role}</p>

      <div className="mt-3 flex-1 border-t border-line/70 pt-3 text-xs leading-5">
        {state === "working" ? (
          <>
            <p className="text-mist">{step?.instruction}</p>
            <p className="mt-1.5 truncate font-mono text-cyan-200">→ {lastTool ? lastTool.tool : "starting"}</p>
          </>
        ) : state === "done" && step ? (
          <>
            <p className="text-mist">
              {step.tools.length} tool {step.tools.length === 1 ? "call" : "calls"}
              {step.durationMs !== undefined ? ` · ${formatDuration(step.durationMs)}` : ""}
              {step.attempts > 1 ? ` · ${step.attempts} attempts` : ""}
            </p>
            <p className="mt-1.5">{step.origin ? <OriginBadge origin={step.origin} /> : null}</p>
          </>
        ) : state === "failed" ? (
          <p className="text-rose-200">{step?.error ?? "This agent could not complete its step."}</p>
        ) : state === "queued" ? (
          <p className="text-mist">{step?.reason}</p>
        ) : state === "skipped" ? (
          <p className="text-fog">{conversation ? "Not needed for conversation." : "Not used for this task."}</p>
        ) : (
          <p className="text-fog">{agent.capabilities.slice(0, 3).join(" · ")}</p>
        )}
        {manual && state !== "standby" ? (
          <p className="mt-2">
            <Badge tone={STATE_TONE[state]}>{STATE_LABEL[state]}</Badge>
          </p>
        ) : null}
      </div>
    </li>
  );
}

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
      className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed ${
        manual === value ? "bg-ink-700 text-snow" : "text-fog hover:text-snow"
      }`}
    >
      {label}
    </button>
  );

  return (
    <section className="rounded-2xl border border-line bg-ink-900/40 p-5 backdrop-blur-sm" aria-label="Agent team">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <span
          className={`grid size-11 shrink-0 place-items-center rounded-xl border border-iris/50 bg-iris/15 text-violet-300 ${
            view.phase === "planning" ? "animate-halo" : ""
          }`}
        >
          <OrchestratorIcon />
        </span>
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="text-sm font-semibold text-snow">Orchestrator and agent team</h2>
          <p className="mt-0.5 text-xs text-fog" aria-live="polite">
            {statusLine(view)}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex rounded-full border border-line bg-ink-850 p-0.5" role="group" aria-label="How agents are chosen">
            {modeButton(false, "Auto")}
            {modeButton(true, "Choose agents")}
          </div>
          {run ? <StatusBadge status={run.status} /> : <Badge>Idle</Badge>}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <div
          role="progressbar"
          aria-label="Execution progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={view.progress}
          className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-ink-800"
        >
          <div
            className="bg-accent-gradient h-full rounded-full transition-[width] duration-700 ease-out"
            style={{ width: `${view.progress}%` }}
          />
          {busy ? <div className="animate-sweep absolute inset-y-0 w-1/3 bg-white/20 blur-sm" aria-hidden="true" /> : null}
        </div>
        <span className="w-10 text-right font-mono text-xs tabular-nums text-mist">{view.progress}%</span>
      </div>

      <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {AGENTS.map((agent) => {
          const step = view.steps.find((entry) => entry.agentId === agent.id);
          return (
            <AgentCard
              key={agent.id}
              agent={agent}
              step={step}
              order={step ? view.steps.indexOf(step) + 1 : null}
              planned={planned}
              conversation={Boolean(view.plan?.directReply)}
              manual={manual}
              picked={picked.includes(agent.id)}
              locked={locked}
              onToggle={() => onToggle(agent.id)}
            />
          );
        })}
      </ul>

      <p className="mt-4 text-xs leading-5 text-fog">
        {view.plan
          ? view.plan.reasoning
          : manual
            ? "Tick the agents you want on the task. The orchestrator still adds Research when nobody supplies material, and Report when several agents contribute."
            : "The orchestrator reads the task and picks the agents it needs. A simple question may need only one; a task with data and writing uses several."}
      </p>
    </section>
  );
}
