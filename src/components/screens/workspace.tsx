"use client";

import { useMemo, useState } from "react";
import { SAMPLE_TASKS } from "@/lib/agents/catalog";
import type { AgentId } from "@/lib/orchestrator/types";
import { buildRunView, formatClock } from "@/lib/orchestrator/view";
import { ArrowIcon, StopIcon } from "../icons";
import { Markdown } from "../markdown";
import { OutputPanel, Timeline } from "../run-panels";
import { useRun } from "../run-provider";
import { TeamBoard } from "../team-board";
import { buttonClasses, PageHeader, Panel } from "../ui";

const MAX_LENGTH = 2000;

export function WorkspaceScreen() {
  const { current, isRunning, draft, setDraft, start, stop, provider, thread, newConversation } = useRun();
  // Earlier exchanges of this conversation, newest first. The current one is shown in full below instead.
  const earlier = useMemo(() => thread.filter((run) => run.id !== current?.id).reverse(), [thread, current]);
  const live = provider?.active.live ?? false;
  const view = useMemo(() => buildRunView(current), [current]);
  // "Choose agents" mode: the user ticks who works on the task instead of the orchestrator deciding.
  const [manual, setManual] = useState(false);
  const [picked, setPicked] = useState<AgentId[]>([]);
  const needsPick = manual && picked.length === 0;
  const canSubmit = draft.trim().length >= 2 && !isRunning && !needsPick;

  const submit = () => {
    if (!canSubmit) return;
    start(draft, manual ? picked : []);
    setDraft(""); // Like a chat: the message moves down and the box is ready for the next one.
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
              // Enter sends; Shift + Enter adds a new line. (Not while an input method is composing text.)
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                submit();
              }
            }}
            rows={3}
            maxLength={MAX_LENGTH}
            placeholder="Say hi, ask a question, or give a task: e.g. Analyse the sales data and write a memo for management"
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
                <span className="hidden sm:inline">Enter to send, Shift + Enter for a new line.</span>
              )}
            </p>
            {isRunning ? (
              <button type="button" onClick={stop} className={buttonClasses.danger}>
                <StopIcon className="size-4" />
                Stop run
              </button>
            ) : (
              <button type="submit" disabled={!canSubmit} className={buttonClasses.primary}>
                Send
                <ArrowIcon className="size-4" />
              </button>
            )}
          </div>
        </form>
      </Panel>

      {thread.length > 0 || current ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 px-1">
          <p className="text-xs leading-5 text-fog">
            <span className="mr-2 inline-block size-1.5 rounded-full bg-aqua align-middle" aria-hidden="true" />
            {thread.length === 0
              ? "Conversation memory is on. NEWUS will remember this exchange for your next message."
              : `NEWUS remembers ${thread.length} ${thread.length === 1 ? "exchange" : "exchanges"} from this conversation${
                  live ? "" : ". Follow-ups such as “make it shorter” need the AI model"
                }.`}
          </p>
          <button type="button" onClick={newConversation} disabled={isRunning} className={buttonClasses.secondary}>
            New conversation
          </button>
        </div>
      ) : null}

      {current ? (
        <div className="mt-4 flex justify-end">
          <div className="max-w-3xl rounded-2xl rounded-tr-md border border-iris/30 bg-iris/10 px-4 py-3">
            <p className="text-[0.7rem] font-medium uppercase tracking-[0.14em] text-violet-300">You</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-snow">{current.task}</p>
          </div>
        </div>
      ) : null}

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

          {earlier.length ? (
            <Panel>
              <div className="border-b border-line px-5 py-4">
                <h2 className="text-sm font-semibold tracking-wide text-snow">Earlier in this conversation</h2>
                <p className="mt-0.5 text-xs text-fog">What NEWUS remembers, newest first. Open one to read the full answer.</p>
              </div>
              <ol className="divide-y divide-line/70">
                {earlier.map((run) => (
                  <li key={run.id} className="px-5 py-4">
                    <p className="text-[0.7rem] font-medium uppercase tracking-[0.14em] text-violet-300">
                      You <span className="ml-2 font-mono normal-case tracking-normal text-fog">{formatClock(run.startedAt)}</span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-snow">{run.task}</p>
                    <details className="group mt-3">
                      <summary className="cursor-pointer list-none text-xs font-medium text-cyan-200 transition hover:text-snow">
                        <span className="group-open:hidden">Show NEWUS&apos;s answer</span>
                        <span className="hidden group-open:inline">Hide answer</span>
                      </summary>
                      <div className="mt-3 rounded-xl border border-line/70 bg-ink-850 p-4">
                        <Markdown source={run.output ?? ""} />
                      </div>
                    </details>
                  </li>
                ))}
              </ol>
            </Panel>
          ) : null}
        </div>
        <div className="lg:sticky lg:top-8 lg:self-start">
          <Timeline run={current} />
        </div>
      </div>
    </>
  );
}
