"use client";

import { useMemo, useState } from "react";
import { AGENT_BY_ID } from "@/lib/agents/catalog";
import type { RunRecord } from "@/lib/orchestrator/types";
import { buildRunView, formatClock, formatDuration } from "@/lib/orchestrator/view";
import { CheckIcon, CopyIcon } from "./icons";
import { Markdown } from "./markdown";
import { statusLine } from "./run-panels";
import { Badge, ORIGIN_TONE } from "./ui";

const FINAL_TAB = "final";

const ORIGIN_TEXT = {
  computed: "Computed from sample data",
  ai: "AI-written",
  simulated: "Simulated text",
} as const;

/** One exchange in the conversation: the user's message, then NEWUS's answer. */
export function ChatTurn({ run, onOpenExecution }: { run: RunRecord; onOpenExecution?: () => void }) {
  const view = useMemo(() => buildRunView(run), [run]);
  const [tab, setTab] = useState(FINAL_TAB);
  const [copied, setCopied] = useState(false);

  // With several agents, each one's own contribution can be read in a tab.
  const contributions = view.steps.filter((step) => step.output);
  const showTabs = view.steps.length > 1 && contributions.length > 0;
  const agentStep = showTabs ? contributions.find((step) => step.id === tab) : undefined;
  const text = agentStep ? agentStep.output : run.output;
  const origin = agentStep ? (agentStep.origin ?? "computed") : view.origin;
  const direct = Boolean(view.plan?.directReply);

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
        className={`flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
          selected ? "border-line bg-ink-700 text-snow" : "border-transparent text-fog hover:text-snow"
        }`}
      >
        {accent ? <span className="size-2 rounded-full" style={{ backgroundColor: accent }} aria-hidden="true" /> : null}
        {label}
      </button>
    );
  };

  return (
    <div className="animate-rise space-y-3" data-turn>
      {/* The user's message */}
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-tr-md border border-iris/30 bg-iris/10 px-4 py-2.5">
          <p className="whitespace-pre-wrap break-words text-sm leading-6 text-snow">{run.task}</p>
          <p className="mt-1 text-right font-mono text-[0.65rem] text-fog">{formatClock(run.startedAt)}</p>
        </div>
      </div>

      {/* NEWUS's answer */}
      <div className="flex gap-3">
        <span className="bg-accent-gradient mt-1 grid size-8 shrink-0 place-items-center rounded-lg shadow-lg shadow-iris/20" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 18V6l12 12V6" />
          </svg>
        </span>

        <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-line bg-ink-900/70">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line/70 px-4 py-2.5">
            <span className="text-sm font-semibold text-snow">NEWUS</span>

            {/* Who worked on this answer */}
            <span className="flex flex-wrap items-center gap-1.5">
              {direct ? (
                <span className="rounded-full border border-line px-2 py-0.5 text-[0.7rem] text-mist">Answered directly, no agents</span>
              ) : (
                view.steps.map((step) => {
                  const agent = AGENT_BY_ID[step.agentId];
                  return (
                    <span
                      key={step.id}
                      className={`flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[0.7rem] ${
                        step.status === "pending" ? "text-fog" : "text-snow"
                      }`}
                      style={{
                        borderColor: step.status === "pending" ? "var(--color-line)" : `color-mix(in srgb, ${agent.accent} 55%, transparent)`,
                      }}
                    >
                      <span
                        className={`size-1.5 rounded-full ${step.status === "running" ? "animate-halo" : ""}`}
                        style={{ backgroundColor: step.status === "failed" ? "#fb7185" : agent.accent, color: agent.accent }}
                        aria-hidden="true"
                      />
                      {agent.name.replace(" Agent", "")}
                      {step.status === "failed" ? " (failed)" : ""}
                    </span>
                  );
                })
              )}
            </span>

            <span className="ml-auto flex items-center gap-2">
              {text ? <Badge tone={ORIGIN_TONE[origin]}>{ORIGIN_TEXT[origin]}</Badge> : null}
              {view.durationMs !== undefined && run.status !== "running" ? (
                <span className="font-mono text-[0.7rem] text-fog">{formatDuration(view.durationMs)}</span>
              ) : null}
              <button
                type="button"
                onClick={copy}
                disabled={!text}
                aria-label={copied ? "Copied" : "Copy this answer"}
                title={copied ? "Copied" : "Copy"}
                className="grid size-7 place-items-center rounded-lg border border-line text-mist transition hover:border-electric/60 hover:text-snow disabled:cursor-not-allowed disabled:opacity-40"
              >
                {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
              </button>
            </span>
          </div>

          {showTabs ? (
            <div role="tablist" aria-label="Choose which output to read" className="flex gap-1 overflow-x-auto border-b border-line/70 px-3 py-2">
              {tabButton(FINAL_TAB, "Combined response")}
              {contributions.map((step) =>
                tabButton(step.id, AGENT_BY_ID[step.agentId].name.replace(" Agent", ""), AGENT_BY_ID[step.agentId].accent),
              )}
            </div>
          ) : null}

          <div className="px-4 py-4">
            {text ? (
              <div key={agentStep?.id ?? FINAL_TAB}>
                <Markdown source={text} />
              </div>
            ) : run.status === "running" ? (
              <div role="status">
                <p className="text-sm text-mist">{statusLine(view)}…</p>
                <div className="mt-3 space-y-2.5" aria-hidden="true">
                  {[88, 70, 80].map((width) => (
                    <div key={width} className="relative h-2.5 overflow-hidden rounded-full bg-ink-800" style={{ width: `${width}%` }}>
                      <div className="animate-sweep absolute inset-y-0 w-1/3 bg-white/10 blur-sm" />
                    </div>
                  ))}
                </div>
              </div>
            ) : run.status === "cancelled" ? (
              <p className="text-sm text-fog">You stopped this before an answer was produced.</p>
            ) : (
              <p className="text-sm leading-6 text-rose-200">{run.error ?? "Something went wrong and no answer was produced."}</p>
            )}
          </div>

          {onOpenExecution && run.status !== "running" && !direct && view.steps.length ? (
            <div className="border-t border-line/70 px-4 py-2">
              <button type="button" onClick={onOpenExecution} className="text-xs font-medium text-cyan-200 transition hover:text-snow">
                See how the agents produced this ({view.toolCalls} tool {view.toolCalls === 1 ? "call" : "calls"}) →
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
