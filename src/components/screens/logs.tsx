"use client";

import { useMemo, useState } from "react";
import { AGENTS } from "@/lib/agents/catalog";
import type { AgentId, RunEvent } from "@/lib/orchestrator/types";
import { describeEvent, formatDateTime, formatClock } from "@/lib/orchestrator/view";
import { TONE_DOT } from "../run-panels";
import { useRun } from "../run-provider";
import { EmptyState, PageHeader, Panel } from "../ui";

type AgentFilter = "all" | "orchestrator" | AgentId;

const selectClasses =
  "rounded-lg border border-line bg-ink-850 px-3 py-2 text-sm text-snow outline-none transition focus:border-electric/60";

export function LogsScreen() {
  const { current, history } = useRun();
  const [agentFilter, setAgentFilter] = useState<AgentFilter>("all");
  const [problemsOnly, setProblemsOnly] = useState(false);

  // Current run first (it is not in history until it finishes), then past runs, newest first.
  const runs = useMemo(() => {
    const past = history.filter((run) => run.id !== current?.id);
    return current ? [current, ...past] : past;
  }, [current, history]);

  const groups = useMemo(
    () =>
      runs
        .map((run) => ({
          run,
          lines: run.events
            .map((event: RunEvent) => ({ event, line: describeEvent(event) }))
            .filter(({ line }) => {
              if (problemsOnly && line.tone !== "warn" && line.tone !== "error") return false;
              if (agentFilter === "all") return true;
              if (agentFilter === "orchestrator") return !line.agentId;
              return line.agentId === agentFilter;
            }),
        }))
        .filter((group) => group.lines.length > 0),
    [runs, agentFilter, problemsOnly],
  );

  const total = groups.reduce((sum, group) => sum + group.lines.length, 0);

  return (
    <>
      <PageHeader
        eyebrow="Agent Activity Logs"
        title="Every event, from every run"
        description="A complete record of what the orchestrator and each agent did. Filter by agent or show only retries and failures."
      />

      {runs.length === 0 ? (
        <EmptyState
          title="No activity recorded yet"
          description="Logs are written as tasks run. Start one in the workspace and its events are listed here."
          actionHref="/"
          actionLabel="Go to workspace"
        />
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-fog">
              Source
              <select
                value={agentFilter}
                onChange={(event) => setAgentFilter(event.target.value as AgentFilter)}
                className={selectClasses}
              >
                <option value="all">Everything</option>
                <option value="orchestrator">Orchestrator</option>
                {AGENTS.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-mist">
              <input
                type="checkbox"
                checked={problemsOnly}
                onChange={(event) => setProblemsOnly(event.target.checked)}
                className="size-4 accent-violet-500"
              />
              Retries and failures only
            </label>
            <span className="ml-auto font-mono text-xs tabular-nums text-fog">{total} events</span>
          </div>

          {groups.length === 0 ? (
            <EmptyState title="Nothing matches these filters" description="Try a different source, or turn off the retries and failures filter." />
          ) : (
            <div className="space-y-5">
              {groups.map(({ run, lines }) => (
                <Panel key={run.id} className="overflow-hidden">
                  <div className="border-b border-line bg-ink-850/60 px-5 py-3">
                    <p className="truncate text-sm font-medium text-snow">{run.task}</p>
                    <p className="mt-0.5 text-xs text-fog">{formatDateTime(run.startedAt)}</p>
                  </div>
                  <ul className="divide-y divide-line/60">
                    {lines.map(({ event, line }, index) => (
                      <li key={index} className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-0.5 px-5 py-2.5 sm:grid-cols-[5.5rem_4.5rem_1fr]">
                        <time className="font-mono text-xs tabular-nums text-fog">{formatClock(event.at)}</time>
                        <span className="flex items-center gap-2 text-xs text-mist">
                          <span className={`size-2 rounded-full ${TONE_DOT[line.tone]}`} aria-hidden="true" />
                          {line.label}
                        </span>
                        <p className="col-span-2 min-w-0 text-sm text-snow sm:col-span-1">
                          {line.title}
                          {line.detail ? <span className="break-words text-fog"> · {line.detail}</span> : null}
                        </p>
                      </li>
                    ))}
                  </ul>
                </Panel>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
