"use client";

import { useRouter } from "next/navigation";
import { AGENT_BY_ID } from "@/lib/agents/catalog";
import type { AgentId, RunRecord } from "@/lib/orchestrator/types";
import { formatDateTime, formatDuration } from "@/lib/orchestrator/view";
import { AgentIcon, ArrowIcon } from "../icons";
import { useRun } from "../run-provider";
import { buttonClasses, EmptyState, PageHeader, Panel, StatusBadge } from "../ui";

function agentsOf(run: RunRecord): AgentId[] {
  for (const event of run.events) {
    if (event.type === "plan_created") return event.plan.steps.map((step) => step.agentId);
  }
  return [];
}

export function HistoryScreen() {
  const router = useRouter();
  const { history, openRun, setDraft } = useRun();

  const open = (id: string) => {
    openRun(id);
    router.push("/execution");
  };

  const rerun = (task: string) => {
    setDraft(task);
    router.push("/");
  };

  return (
    <>
      <PageHeader
        eyebrow="Task History"
        title="Past runs"
        description="The last 25 runs are kept in this browser's local storage. Nothing is sent to a database."
      />

      {history.length === 0 ? (
        <EmptyState
          title="No runs yet"
          description="Finished tasks are saved here automatically so you can reopen their full execution later."
          actionHref="/"
          actionLabel="Go to workspace"
        />
      ) : (
        <ul className="space-y-3">
          {history.map((run) => (
            <li key={run.id}>
              <Panel as="article" className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4 transition hover:border-ink-700">
                <div className="min-w-0 flex-1 basis-72">
                  <p className="truncate text-sm font-medium text-snow">{run.task}</p>
                  <p className="mt-1 text-xs text-fog">
                    {formatDateTime(run.startedAt)}
                    {run.finishedAt ? ` · ${formatDuration(run.finishedAt - run.startedAt)}` : ""}
                    {` · ${run.mode} mode`}
                  </p>
                </div>

                <ul className="flex items-center gap-1.5" aria-label="Agents used">
                  {agentsOf(run).map((agentId) => (
                    <li
                      key={agentId}
                      title={AGENT_BY_ID[agentId].name}
                      className="grid size-7 place-items-center rounded-lg"
                      style={{
                        color: AGENT_BY_ID[agentId].accent,
                        backgroundColor: `color-mix(in srgb, ${AGENT_BY_ID[agentId].accent} 14%, transparent)`,
                      }}
                    >
                      <AgentIcon agentId={agentId} className="size-3.5" />
                      <span className="sr-only">{AGENT_BY_ID[agentId].name}</span>
                    </li>
                  ))}
                </ul>

                <StatusBadge status={run.status} />

                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => rerun(run.task)} className={buttonClasses.secondary}>
                    Run again
                  </button>
                  <button type="button" onClick={() => open(run.id)} className={buttonClasses.secondary}>
                    Open
                    <ArrowIcon className="size-4" />
                  </button>
                </div>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
