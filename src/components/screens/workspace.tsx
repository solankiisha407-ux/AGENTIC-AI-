"use client";

import { useMemo, useState } from "react";
import { SAMPLE_TASKS } from "@/lib/agents/catalog";
import type { AgentId } from "@/lib/orchestrator/types";
import { buildRunView } from "@/lib/orchestrator/view";
import { ArrowIcon, StopIcon } from "../icons";
import { OutputPanel, Timeline } from "../run-panels";
import { useRun } from "../run-provider";
import { TeamBoard } from "../team-board";
import { buttonClasses, PageHeader, Panel } from "../ui";

const MAX_LENGTH = 2000;

export function WorkspaceScreen() {
  const { current, isRunning, draft, setDraft, start, stop, provider } = useRun();
  const live = provider?.active.live ?? false;
  const view = useMemo(() => buildRunView(current), [current]);
  // "Choose agents" mode: the user ticks who works on the task instead of the orchestrator deciding.
  const [manual, setManual] = useState(false);
  const [picked, setPicked] = useState<AgentId[]>([]);
  const needsPick = manual && picked.length === 0;
  const canSubmit = draft.trim().length >= 3 && !isRunning && !needsPick;

  const submit = () => {
    if (canSubmit) start(draft, manual ? picked : []);
  };

  const togglePick = (agentId: AgentId) =>
    setPicked((current) => (current.includes(agentId) ? current.filter((id) => id !== agentId) : [...current, agentId]));

  return (
    <>
      <PageHeader
        eyebrow="AI Workspace"
        title={
          <>
            Describe the outcome. <span className="text-gradient">The agents handle the rest.</span>
          </>
        }
        description="An orchestrator reads your task, picks the specialists it needs, coordinates their work and returns one combined response."
      />

      <Panel className="overflow-hidden transition-colors focus-within:border-electric/50">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label htmlFor="task" className="sr-only">
            Task
          </label>
          <textarea
            id="task"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                submit();
              }
            }}
            rows={4}
            maxLength={MAX_LENGTH}
            placeholder="e.g. Analyse the sales data, evaluate campaign performance and create a full report"
            className="block w-full resize-none bg-transparent px-5 pt-5 text-base leading-7 text-snow outline-none placeholder:text-fog/70"
          />

          <div className="flex flex-wrap gap-2 px-5 pb-4 pt-2">
            {SAMPLE_TASKS.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setDraft(sample)}
                className="max-w-full truncate rounded-full border border-line bg-ink-850 px-3 py-1.5 text-xs text-mist transition hover:border-iris/60 hover:text-snow"
              >
                {sample}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-ink-850/60 px-5 py-3.5">
            <p className="text-xs leading-5 text-fog">
              {live ? (
                <>
                  <span className="font-medium text-emerald-200">Live AI.</span> {provider?.active.label} plans the task and
                  writes the text; data analysis is computed on sample files.{" "}
                </>
              ) : (
                <>
                  <span className="font-medium text-amber-200">Mock mode.</span> Data analysis runs for real on sample
                  files; written text is simulated.{" "}
                </>
              )}
              {needsPick ? (
                <span className="font-medium text-amber-200">Tick at least one agent below, or switch back to Auto.</span>
              ) : (
                <span className="hidden sm:inline">Ctrl + Enter to run.</span>
              )}
            </p>
            {isRunning ? (
              <button type="button" onClick={stop} className={buttonClasses.danger}>
                <StopIcon className="size-4" />
                Stop run
              </button>
            ) : (
              <button type="submit" disabled={!canSubmit} className={buttonClasses.primary}>
                Run task
                <ArrowIcon className="size-4" />
              </button>
            )}
          </div>
        </form>
      </Panel>

      <div className="mt-6">
        <TeamBoard
          run={current}
          view={view}
          manual={manual}
          picked={picked}
          locked={isRunning}
          onManualChange={setManual}
          onToggle={togglePick}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="space-y-6">
          <OutputPanel key={current?.id ?? "none"} run={current} view={view} />
        </div>
        <div className="lg:sticky lg:top-8 lg:self-start">
          <Timeline run={current} />
        </div>
      </div>
    </>
  );
}
