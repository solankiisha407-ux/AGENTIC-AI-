"use client";

import { useMemo } from "react";
import { AGENT_BY_ID } from "@/lib/agents/catalog";
import { buildRunView, formatDateTime, formatDuration, type StepView } from "@/lib/orchestrator/view";
import { AgentIcon } from "../icons";
import { Markdown } from "../markdown";
import { OutputPanel, RelayTrack } from "../run-panels";
import { useRun } from "../run-provider";
import { Badge, buttonClasses, EmptyState, OriginBadge, PageHeader, Panel } from "../ui";

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-ink-900/70 px-4 py-3.5">
      <p className="text-xs text-fog">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-snow">{value}</p>
    </div>
  );
}

const STEP_TONE = { pending: "neutral", running: "active", completed: "success", failed: "error" } as const;
const STEP_LABEL = { pending: "Queued", running: "Working", completed: "Completed", failed: "Failed" } as const;

function StepCard({ step, index }: { step: StepView; index: number }) {
  const agent = AGENT_BY_ID[step.agentId];
  return (
    <Panel as="article" className="overflow-hidden">
      <div className="flex flex-wrap items-start gap-4 px-5 py-4">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-xl"
          style={{ color: agent.accent, backgroundColor: `color-mix(in srgb, ${agent.accent} 14%, transparent)` }}
        >
          <AgentIcon agentId={step.agentId} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs text-fog">Step {index + 1}</p>
          <h3 className="text-base font-semibold text-snow">{agent.name}</h3>
          <p className="mt-1 text-sm leading-6 text-mist">{step.instruction}</p>
          <p className="mt-1 text-xs leading-5 text-fog">Why selected: {step.reason}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {step.attempts > 1 ? <Badge tone="warn">{step.attempts} attempts</Badge> : null}
          {step.simulated !== undefined ? <OriginBadge simulated={step.simulated} /> : null}
          <Badge tone={STEP_TONE[step.status]}>
            {STEP_LABEL[step.status]}
            {step.durationMs !== undefined ? ` · ${formatDuration(step.durationMs)}` : ""}
          </Badge>
        </div>
      </div>

      {step.tools.length ? (
        <div className="border-t border-line px-5 py-4">
          <h4 className="text-xs font-medium uppercase tracking-[0.14em] text-fog">Tool calls</h4>
          <ol className="mt-3 space-y-2">
            {step.tools.map((tool, toolIndex) => (
              <li key={toolIndex} className="rounded-lg border border-line/70 bg-ink-850 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-xs text-cyan-200">
                    {tool.tool}
                    <span className="text-fog">({tool.input})</span>
                  </p>
                  <span
                    className={`text-xs ${
                      tool.status === "ok" ? "text-emerald-300" : tool.status === "error" ? "text-rose-300" : "text-blue-200"
                    }`}
                  >
                    {tool.status === "ok" ? "Returned" : tool.status === "error" ? "Failed" : "Running"}
                    {tool.durationMs !== undefined ? ` · ${formatDuration(tool.durationMs)}` : ""}
                  </span>
                </div>
                {tool.summary ? <p className="mt-1 text-xs leading-5 text-mist">{tool.summary}</p> : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}

      {step.error ? (
        <p className="border-t border-line px-5 py-4 text-sm leading-6 text-rose-200">{step.error}</p>
      ) : null}

      {step.output ? (
        <details className="group border-t border-line">
          <summary className="cursor-pointer list-none px-5 py-3 text-sm font-medium text-mist transition hover:text-snow">
            <span className="group-open:hidden">Show this agent&apos;s output</span>
            <span className="hidden group-open:inline">Hide this agent&apos;s output</span>
          </summary>
          <div className="px-5 pb-5">
            <Markdown source={step.output} />
          </div>
        </details>
      ) : null}
    </Panel>
  );
}

export function ExecutionScreen() {
  const { viewed, current, openRun } = useRun();
  const view = useMemo(() => buildRunView(viewed), [viewed]);
  const fromHistory = viewed !== null && viewed.id !== current?.id;

  return (
    <>
      <PageHeader
        eyebrow="Task Execution Center"
        title="Inside the run"
        description="The plan the orchestrator made, what each agent was asked to do, the tools it called and what it returned."
      >
        {fromHistory ? (
          <button type="button" onClick={() => openRun(null)} className={buttonClasses.secondary}>
            Back to current run
          </button>
        ) : null}
      </PageHeader>

      {!viewed ? (
        <EmptyState
          title="No run to show yet"
          description="Start a task in the workspace, or open a past run from Task History, and its full execution appears here."
          actionHref="/"
          actionLabel="Go to workspace"
        />
      ) : (
        <div className="space-y-6">
          <Panel className="px-5 py-4">
            <p className="text-xs text-fog">
              {fromHistory ? "From history" : "Current run"} · started {formatDateTime(viewed.startedAt)}
            </p>
            <p className="mt-1.5 text-base leading-7 text-snow">{viewed.task}</p>
          </Panel>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Metric label="Agents" value={String(view.steps.length)} />
            <Metric label="Tool calls" value={String(view.toolCalls)} />
            <Metric label="Retries" value={String(view.retries)} />
            <Metric label="Duration" value={view.durationMs !== undefined ? formatDuration(view.durationMs) : "Running"} />
          </div>

          <RelayTrack run={viewed} view={view} />

          {view.steps.map((step, index) => (
            <StepCard key={step.id} step={step} index={index} />
          ))}

          <OutputPanel run={viewed} view={view} />
        </div>
      )}
    </>
  );
}
