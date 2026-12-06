"use client";

import { useEffect, useRef, useState } from "react";
import { AGENT_BY_ID } from "@/lib/agents/catalog";
import type { RunRecord } from "@/lib/orchestrator/types";
import {
  describeEvent,
  formatClock,
  formatDuration,
  type RunView,
  type StepView,
  type Tone,
} from "@/lib/orchestrator/view";
import { AgentIcon, CheckIcon, CopyIcon, CrossIcon, OrchestratorIcon } from "./icons";
import { Markdown } from "./markdown";
import { Badge, buttonClasses, ORIGIN_TONE, Panel, PanelHeader, StatusBadge } from "./ui";

const OUTPUT_LABEL = {
  computed: "Computed from sample data",
  ai: "Includes AI-written text",
  simulated: "Includes simulated text",
} as const;

/* ------------------------------------------------------------------ */
/* Relay track: orchestrator → selected agents → response              */
/* ------------------------------------------------------------------ */

type NodeState = "pending" | "running" | "completed" | "failed";

function RelayNode({
  label,
  caption,
  state,
  accent,
  first,
  children,
}: {
  label: string;
  caption: string;
  state: NodeState;
  accent: string;
  first?: boolean;
  children: React.ReactNode;
}) {
  const reached = state !== "pending";
  const color = state === "failed" ? "#fb7185" : accent;
  return (
    <li className="relative flex min-w-24 flex-1 flex-col items-center text-center">
      {first ? null : (
        <span
          aria-hidden="true"
          className="absolute right-1/2 top-5 h-px w-full transition-colors duration-500"
          style={{ background: reached ? `linear-gradient(90deg, transparent, ${color})` : "var(--color-line)" }}
        />
      )}
      <span
        className={`relative z-10 grid size-10 place-items-center rounded-full border bg-ink-850 transition-colors duration-500 ${
          state === "running" ? "animate-halo" : ""
        }`}
        style={
          reached
            ? { color, borderColor: color, backgroundColor: `color-mix(in srgb, ${color} 14%, var(--color-ink-850))` }
            : { color: "var(--color-fog)", borderColor: "var(--color-line)" }
        }
      >
        {state === "failed" ? <CrossIcon className="size-4" /> : children}
      </span>
      <span className={`mt-3 text-xs font-medium ${reached ? "text-snow" : "text-fog"}`}>{label}</span>
      <span className="mt-0.5 text-[0.7rem] text-fog">{caption}</span>
    </li>
  );
}

const STEP_CAPTION: Record<StepView["status"], string> = {
  pending: "Queued",
  running: "Working",
  completed: "Done",
  failed: "Failed",
};

export function statusLine(view: RunView): string {
  switch (view.phase) {
    case "idle":
      return "Waiting for a task";
    case "planning":
      return "Reading the task and choosing agents";
    case "working": {
      if (!view.active) return "Handing over to the next agent";
      const position = view.steps.findIndex((step) => step.id === view.active?.id) + 1;
      return `${AGENT_BY_ID[view.active.agentId].persona.name} is working (step ${position} of ${view.steps.length})`;
    }
    case "done":
      return `Finished${view.durationMs ? ` in ${formatDuration(view.durationMs)}` : ""}`;
    case "partial":
      return "Finished with a partial result";
    case "failed":
      return "The run failed";
    case "cancelled":
      return "Stopped before finishing";
  }
}

export function RelayTrack({ run, view }: { run: RunRecord | null; view: RunView }) {
  const finished = view.phase === "done" || view.phase === "partial";
  const busy = view.phase === "planning" || view.phase === "working";

  return (
    <Panel>
      <PanelHeader title="Orchestrator" hint={statusLine(view)}>
        {run ? <StatusBadge status={run.status} /> : <Badge>Idle</Badge>}
      </PanelHeader>

      <div className="px-5 py-6">
        <ol className="flex items-start overflow-x-auto pb-1">
          <RelayNode
            first
            label="Orchestrator"
            caption={view.phase === "planning" ? "Planning" : view.plan ? "Planned" : "Ready"}
            state={view.phase === "planning" ? "running" : view.plan ? "completed" : "pending"}
            accent="#8b5cf6"
          >
            <OrchestratorIcon className="size-[1.15rem]" />
          </RelayNode>

          {view.steps.length ? (
            view.steps.map((step) => (
              <RelayNode
                key={step.id}
                label={AGENT_BY_ID[step.agentId].name.replace(" Agent", "")}
                caption={STEP_CAPTION[step.status]}
                state={step.status}
                accent={AGENT_BY_ID[step.agentId].accent}
              >
                <AgentIcon agentId={step.agentId} className="size-[1.15rem]" />
              </RelayNode>
            ))
          ) : (
            <RelayNode label="Agents" caption="Chosen per task" state="pending" accent="#4f7dff">
              <span className="text-sm font-semibold">?</span>
            </RelayNode>
          )}

          <RelayNode
            label="Response"
            caption={finished ? "Ready" : "Pending"}
            state={finished ? "completed" : view.phase === "failed" ? "failed" : "pending"}
            accent="#2dd4e6"
          >
            <CheckIcon className="size-4" />
          </RelayNode>
        </ol>

        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between text-xs text-fog">
            <span>Execution progress</span>
            <span className="font-mono tabular-nums text-mist">{view.progress}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Execution progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={view.progress}
            className="relative h-1.5 overflow-hidden rounded-full bg-ink-800"
          >
            <div
              className="bg-accent-gradient h-full rounded-full transition-[width] duration-700 ease-out"
              style={{ width: `${view.progress}%` }}
            />
            {busy ? <div className="animate-sweep absolute inset-y-0 w-1/3 bg-white/20 blur-sm" aria-hidden="true" /> : null}
          </div>
        </div>

        {view.plan ? (
          <div className="mt-6">
            <h3 className="text-xs font-medium uppercase tracking-[0.14em] text-fog">Selected agents</h3>
            <ul className="mt-3 divide-y divide-line/70 rounded-xl border border-line">
              {view.steps.map((step) => {
                const agent = AGENT_BY_ID[step.agentId];
                const lastTool = step.tools[step.tools.length - 1];
                return (
                  <li key={step.id} className="animate-rise flex items-start gap-3 px-4 py-3">
                    <span
                      className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg"
                      style={{ color: agent.accent, backgroundColor: `color-mix(in srgb, ${agent.accent} 14%, transparent)` }}
                    >
                      <AgentIcon agentId={step.agentId} className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-snow">{agent.name}</p>
                      <p className="mt-0.5 text-xs leading-5 text-fog">{step.reason}</p>
                      {step.status === "running" && lastTool ? (
                        <p className="mt-1 font-mono text-xs text-cyan-200">→ {lastTool.tool}</p>
                      ) : null}
                    </div>
                    <span className="shrink-0 pt-0.5 text-xs text-fog">
                      {step.status === "completed" && step.durationMs !== undefined
                        ? formatDuration(step.durationMs)
                        : STEP_CAPTION[step.status]}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs leading-5 text-fog">{view.plan.reasoning}</p>
          </div>
        ) : (
          <p className="mt-6 text-sm leading-6 text-fog">
            Submit a task and the orchestrator will decide which agents are needed, hand each one a sub-task and combine
            their results.
          </p>
        )}
      </div>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Live activity timeline                                              */
/* ------------------------------------------------------------------ */

export const TONE_DOT: Record<Tone, string> = {
  neutral: "bg-fog",
  active: "bg-electric",
  success: "bg-emerald-400",
  warn: "bg-amber-300",
  error: "bg-rose-400",
};

export function Timeline({ run }: { run: RunRecord | null }) {
  const scroller = useRef<HTMLDivElement>(null);
  const count = run?.events.length ?? 0;

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [count]);

  return (
    <Panel className="flex flex-col">
      <PanelHeader title="Live activity" hint="Every decision, tool call and result as it happens">
        <span className="font-mono text-xs tabular-nums text-fog">{count} events</span>
      </PanelHeader>
      <div ref={scroller} className="max-h-[34rem] min-h-48 overflow-y-auto px-5 py-4" aria-live="polite">
        {count === 0 ? (
          <p className="py-10 text-center text-sm text-fog">Activity appears here once a task is running.</p>
        ) : (
          <ol className="relative space-y-4 before:absolute before:inset-y-1 before:left-[0.3rem] before:w-px before:bg-line">
            {run?.events.map((event, index) => {
              const line = describeEvent(event);
              return (
                <li key={index} className="animate-rise relative pl-6">
                  <span
                    className={`absolute left-0 top-1.5 size-2.5 rounded-full ring-4 ring-ink-900 ${TONE_DOT[line.tone]}`}
                    aria-hidden="true"
                  />
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-sm font-medium text-snow">{line.title}</p>
                    <time className="shrink-0 font-mono text-[0.7rem] tabular-nums text-fog">{formatClock(event.at)}</time>
                  </div>
                  {line.detail ? <p className="mt-0.5 break-words text-xs leading-5 text-fog">{line.detail}</p> : null}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Output: the combined response, plus a tab for each agent's own work */
/* ------------------------------------------------------------------ */

const FINAL_TAB = "final";

export function OutputPanel({ run, view }: { run: RunRecord | null; view: RunView }) {
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState(FINAL_TAB);

  const contributions = view.steps.filter((step) => step.output);
  const showTabs = view.steps.length > 1 && contributions.length > 0;
  const agentStep = showTabs ? contributions.find((step) => step.id === tab) : undefined;

  const text = agentStep ? agentStep.output : run?.output;
  const origin = agentStep ? (agentStep.origin ?? "computed") : view.origin;

  const copy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access denied: nothing to do.
    }
  };

  const tabButton = (id: string, label: string, accent?: string) => {
    const selected = (agentStep?.id ?? FINAL_TAB) === id;
    return (
      <button
        key={id}
        type="button"
        role="tab"
        aria-selected={selected}
        onClick={() => setTab(id)}
        className={`flex items-center gap-2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
          selected ? "border-line bg-ink-700 text-snow" : "border-transparent text-fog hover:text-snow"
        }`}
      >
        {accent ? <span className="size-2 rounded-full" style={{ backgroundColor: accent }} aria-hidden="true" /> : null}
        {label}
      </button>
    );
  };

  return (
    <Panel>
      <PanelHeader
        title={agentStep ? `${AGENT_BY_ID[agentStep.agentId].name}: its own output` : "Final output"}
        hint={
          agentStep
            ? "What this one agent handed back to the orchestrator"
            : view.plan?.directReply
              ? "Answered by the orchestrator itself, without agents"
              : "The combined response from every agent that ran"
        }
      >
        <div className="flex items-center gap-2">
          {text ? <Badge tone={ORIGIN_TONE[origin]}>{OUTPUT_LABEL[origin]}</Badge> : null}
          <button type="button" onClick={copy} disabled={!text} className={buttonClasses.secondary}>
            {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      </PanelHeader>

      {showTabs ? (
        <div role="tablist" aria-label="Choose which output to read" className="flex gap-1 overflow-x-auto border-b border-line px-4 py-2.5">
          {tabButton(FINAL_TAB, "Combined response")}
          {contributions.map((step) =>
            tabButton(step.id, AGENT_BY_ID[step.agentId].name.replace(" Agent", ""), AGENT_BY_ID[step.agentId].accent),
          )}
        </div>
      ) : null}

      <div className="px-5 py-6" role={showTabs ? "tabpanel" : undefined}>
        {text ? (
          <div key={agentStep?.id ?? FINAL_TAB} className="animate-rise">
            <Markdown source={text} />
          </div>
        ) : run?.status === "running" ? (
          <div className="space-y-3" role="status" aria-label="Agents are working">
            {[92, 78, 85, 60].map((width) => (
              <div key={width} className="relative h-3 overflow-hidden rounded-full bg-ink-800" style={{ width: `${width}%` }}>
                <div className="animate-sweep absolute inset-y-0 w-1/3 bg-white/10 blur-sm" />
              </div>
            ))}
            <p className="pt-2 text-sm text-fog">
              Agents are working. The combined response appears when the last one finishes
              {showTabs ? "; finished agents can already be read in the tabs above." : "."}
            </p>
          </div>
        ) : run?.status === "failed" ? (
          <p className="text-sm leading-6 text-rose-200">{run.error ?? "The run failed before producing a response."}</p>
        ) : run?.status === "cancelled" ? (
          <p className="text-sm leading-6 text-fog">This run was stopped before a response was produced.</p>
        ) : (
          <p className="py-8 text-center text-sm text-fog">The final response appears here after a task finishes.</p>
        )}
      </div>
    </Panel>
  );
}
