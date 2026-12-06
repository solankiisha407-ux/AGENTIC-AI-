"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { SAMPLE_TASKS } from "@/lib/agents/catalog";
import type { AgentId } from "@/lib/orchestrator/types";
import { buildRunView } from "@/lib/orchestrator/view";
import { ChatTurn } from "../chat-turn";
import { ArrowIcon, StopIcon } from "../icons";
import { Timeline } from "../run-panels";
import { useRun } from "../run-provider";
import { TeamBoard } from "../team-board";
import { buttonClasses } from "../ui";

const MAX_LENGTH = 2000;

export function WorkspaceScreen() {
  const router = useRouter();
  const {
    current,
    isRunning,
    draft,
    setDraft,
    start,
    stop,
    provider,
    thread,
    chats,
    activeChatId,
    newConversation,
    openChat,
    openRun,
  } = useRun();
  const live = provider?.active.live ?? false;

  // The conversation window: remembered exchanges, plus the one in progress (or one that failed).
  const turns = useMemo(
    () => (current && !thread.some((run) => run.id === current.id) ? [...thread, current] : thread),
    [thread, current],
  );
  const latest = turns.length ? turns[turns.length - 1] : null;
  const latestView = useMemo(() => buildRunView(latest), [latest]);
  const chatName = chats.find((chat) => chat.id === activeChatId)?.title ?? "New chat";

  // "Choose agents" mode: the user ticks who works on the message instead of the orchestrator deciding.
  const [manual, setManual] = useState(false);
  const [picked, setPicked] = useState<AgentId[]>([]);
  const needsPick = manual && picked.length === 0;
  const canSubmit = draft.trim().length >= 2 && !isRunning && !needsPick;

  const send = (text: string) => {
    if (text.trim().length < 2 || isRunning || needsPick) return;
    start(text, manual ? picked : []);
    setDraft(""); // The message moves into the conversation and the box is ready for the next one.
  };

  const togglePick = (agentId: AgentId) =>
    setPicked((list) => (list.includes(agentId) ? list.filter((id) => id !== agentId) : [...list, agentId]));

  // Keep the newest exchange in view when a message is sent or a saved chat is opened.
  const lastTurn = useRef<HTMLLIElement>(null);
  useEffect(() => {
    lastTurn.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [turns.length, activeChatId]);

  const team = (
    <TeamBoard
      run={latest}
      view={latestView}
      manual={manual}
      picked={picked}
      locked={isRunning}
      onManualChange={setManual}
      onToggle={togglePick}
    />
  );

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_21rem] xl:gap-8">
      {/* ------------------------------ Conversation window ------------------------------ */}
      <div className="flex min-h-[calc(100dvh-7rem)] min-w-0 flex-col lg:min-h-[calc(100dvh-6rem)]">
        <div className="flex flex-wrap items-center gap-3 border-b border-line pb-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-fog">Conversation</p>
            <h1 className="truncate text-lg font-semibold text-snow">{chatName}</h1>
          </div>

          {/* On small screens the saved-chat list in the sidebar is hidden, so offer it here. */}
          {chats.length ? (
            <label className="lg:hidden">
              <span className="sr-only">Open a saved chat</span>
              <select
                value={activeChatId ?? ""}
                disabled={isRunning}
                onChange={(event) => (event.target.value ? openChat(event.target.value) : newConversation())}
                className="max-w-40 rounded-full border border-line bg-ink-850 px-3 py-2 text-sm text-snow"
              >
                <option value="">New chat</option>
                {chats.map((chat) => (
                  <option key={chat.id} value={chat.id}>
                    {chat.title}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <Link href="/" target="_blank" rel="noopener" className={buttonClasses.secondary} title="Open a separate chat in a new browser tab">
            New window
          </Link>
          <button type="button" onClick={newConversation} disabled={isRunning || turns.length === 0} className={buttonClasses.secondary}>
            + New chat
          </button>
        </div>

        {/* On smaller screens the agent team folds away above the conversation. */}
        <details className="group mt-4 xl:hidden">
          <summary className="cursor-pointer list-none rounded-xl border border-line bg-ink-900/70 px-4 py-2.5 text-sm text-mist">
            <span className="font-medium text-snow">Agent team</span>
            <span className="ml-2 text-xs text-fog group-open:hidden">Tap to see who is working</span>
          </summary>
          <div className="mt-3">{team}</div>
        </details>

        {turns.length === 0 ? (
          /* Empty chat: introduce NEWUS and offer starting points. */
          <div className="flex flex-1 flex-col justify-center py-10">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-fog">AI Workspace</p>
            <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight text-snow sm:text-4xl">
              Talk to NEWUS. <span className="text-gradient">The agents handle the work.</span>
            </h2>
            <p className="mt-3 max-w-2xl text-pretty text-sm leading-6 text-mist">
              Say hello, ask a question or hand over a task. The orchestrator answers conversation by itself and brings in
              specialist agents when there is real work to do. It remembers what was said earlier in the chat.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {SAMPLE_TASKS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => send(sample)}
                  disabled={isRunning || needsPick}
                  className="max-w-full truncate rounded-full border border-line bg-ink-850 px-3.5 py-2 text-left text-xs text-mist transition hover:border-iris/60 hover:text-snow disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol className="flex-1 space-y-8 py-6" aria-label="Conversation">
            {turns.map((run, index) => (
              <li key={run.id} ref={index === turns.length - 1 ? lastTurn : undefined} className="scroll-mt-28 lg:scroll-mt-6">
                <ChatTurn
                  run={run}
                  onOpenExecution={() => {
                    openRun(run.id);
                    router.push("/execution");
                  }}
                />
              </li>
            ))}
          </ol>
        )}

        {/* ------------------------------ Message box, fixed to the bottom ------------------------------ */}
        <div className="sticky bottom-0 z-10 -mx-1 bg-gradient-to-t from-ink-950 from-70% to-transparent px-1 pb-3 pt-6">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send(draft);
            }}
            className="overflow-hidden rounded-2xl border border-line bg-ink-900/95 shadow-2xl shadow-black/40 backdrop-blur transition-colors focus-within:border-electric/50"
          >
            <label htmlFor="task" className="sr-only">
              Message NEWUS
            </label>
            <div className="flex items-end gap-3 px-4 pt-3">
              <textarea
                id="task"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  // Enter sends; Shift + Enter adds a new line. (Not while an input method is composing text.)
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    send(draft);
                  }
                }}
                rows={2}
                maxLength={MAX_LENGTH}
                // The surrounding box shows focus with its border, so the inner outline is switched off.
                style={{ outline: "none" }}
                placeholder={turns.length ? "Reply, ask a follow-up, or give a new task" : "Say hi, ask a question, or give a task"}
                className="block max-h-48 min-h-12 w-full resize-none bg-transparent py-1 text-base leading-7 text-snow outline-none placeholder:text-fog/70"
              />
              {isRunning ? (
                <button type="button" onClick={stop} className={`${buttonClasses.danger} mb-1 shrink-0`}>
                  <StopIcon className="size-4" />
                  Stop
                </button>
              ) : (
                <button type="submit" disabled={!canSubmit} className={`${buttonClasses.primary} mb-1 shrink-0`}>
                  Send
                  <ArrowIcon className="size-4" />
                </button>
              )}
            </div>
            <p className="px-4 pb-2.5 pt-1.5 text-xs leading-5 text-fog">
              {needsPick ? (
                <span className="font-medium text-amber-200">Tick at least one agent in the Agent team panel, or switch back to Auto. </span>
              ) : live ? (
                <span className="font-medium text-emerald-200">Live AI. </span>
              ) : (
                <span className="font-medium text-amber-200">Mock mode: written text is simulated. </span>
              )}
              {thread.length
                ? `Remembers ${thread.length} earlier ${thread.length === 1 ? "exchange" : "exchanges"} in this chat. `
                : ""}
              <span className="hidden sm:inline">Enter to send, Shift + Enter for a new line.</span>
            </p>
          </form>
        </div>
      </div>

      {/* ------------------------------ Agents and live activity ------------------------------ */}
      <aside className="hidden space-y-5 xl:sticky xl:top-8 xl:block xl:max-h-[calc(100dvh-4rem)] xl:self-start xl:overflow-y-auto xl:pr-1">
        {team}
        <Timeline run={latest} />
      </aside>
    </div>
  );
}
