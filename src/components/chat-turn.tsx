"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { AGENT_BY_ID, NEWUS, shortRole } from "@/lib/agents/catalog";
import { handoffLine, wrapUpLine } from "@/lib/agents/lines";
import type { RunRecord } from "@/lib/orchestrator/types";
import { buildRunView, formatClock, formatDuration, type StepView } from "@/lib/orchestrator/view";
import { say, stopSpeaking, toSpeech, voiceStore, voiceSupported, type Speaker } from "@/lib/voice";
import { Avatar, type CharacterId, type Expression } from "./characters";
import { CheckIcon, ClipIcon, CopyIcon, SpeakerIcon, StopIcon } from "./icons";
import { Markdown } from "./markdown";
import { Badge, ORIGIN_TONE, OriginBadge } from "./ui";
import { speechId } from "./voice-narrator";

const ORIGIN_TEXT = {
  computed: "Computed from sample data",
  ai: "AI-written",
  simulated: "Simulated text",
} as const;

/** What a bubble says when its "read aloud" button is pressed. */
interface Speech {
  id: string;
  text: string;
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 align-middle" aria-hidden="true">
      {[0, 1, 2].map((dot) => (
        <span key={dot} className="animate-typing size-1.5 rounded-full bg-current" style={{ animationDelay: `${dot * 0.18}s` }} />
      ))}
    </span>
  );
}

/** One speaker's bubble: avatar, name, role, and whatever they say. */
function Bubble({
  who,
  name,
  role,
  color,
  lively,
  expression,
  aside,
  speech,
  children,
}: {
  who: CharacterId;
  name: string;
  role: string;
  color: string;
  lively?: boolean;
  expression?: Expression;
  aside?: React.ReactNode;
  speech?: Speech;
  children: React.ReactNode;
}) {
  // Whether this bubble is the one being read out right now.
  const voice = useSyncExternalStore(voiceStore.subscribe, voiceStore.getSnapshot, voiceStore.getServerSnapshot);
  const speaking = speech !== undefined && voice.item === speech.id;
  const canSpeak = speech !== undefined && speech.text.length > 0 && voiceSupported();

  const toggleSpeech = () => {
    if (!speech) return;
    stopSpeaking();
    if (!speaking) say(who as Speaker, speech.text, speech.id);
  };

  return (
    <div className="animate-rise flex gap-2 sm:gap-3">
      <Avatar who={who} color={color} lively={lively || speaking} expression={speaking ? "happy" : expression} className="size-9 sm:size-14" />
      <div
        className="min-w-0 flex-1 rounded-2xl rounded-tl-md border bg-ink-900/70 px-3 py-2.5 sm:px-4 sm:py-3"
        style={{ borderColor: `color-mix(in srgb, ${color} 32%, var(--color-line))` }}
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="text-sm font-semibold" style={{ color: who === "newus" ? "var(--color-snow)" : color }}>
            {name}
          </span>
          <span className="text-xs text-fog">{role}</span>
          <span className="ml-auto flex items-center gap-2">
            {aside}
            {canSpeak ? (
              <button
                type="button"
                onClick={toggleSpeech}
                aria-label={speaking ? `Stop ${name} speaking` : `Hear ${name} say this`}
                aria-pressed={speaking}
                title={speaking ? "Stop" : "Read aloud"}
                className={`grid size-7 place-items-center rounded-lg border transition ${
                  speaking ? "border-aqua/70 bg-aqua/15 text-cyan-100" : "border-line text-mist hover:border-electric/60 hover:text-snow"
                }`}
              >
                {speaking ? <StopIcon className="size-3.5" /> : <SpeakerIcon className="size-3.5" />}
              </button>
            ) : null}
          </span>
        </div>
        <div className="mt-2">{children}</div>
      </div>
    </div>
  );
}

function AgentBubble({ step, soloAnswer, speechKey }: { step: StepView; soloAnswer: boolean; speechKey: string }) {
  const agent = AGENT_BY_ID[step.agentId];
  const { persona } = agent;
  const lastTool = step.tools[step.tools.length - 1];
  const working = step.status === "running";

  return (
    <Bubble
      who={step.agentId}
      name={persona.name}
      role={shortRole(agent)}
      color={agent.accent}
      lively={working}
      expression={working ? "thinking" : step.status === "failed" ? "worried" : "happy"}
      speech={
        step.status === "completed"
          ? { id: speechKey, text: toSpeech([persona.done, ...(step.agentId === "report" ? [] : (step.highlights ?? []).slice(0, 3))].join("\n")) }
          : undefined
      }
      aside={
        <>
          {step.attempts > 1 ? <Badge tone="warn">{step.attempts} attempts</Badge> : null}
          {step.status === "completed" && step.origin ? <OriginBadge origin={step.origin} /> : null}
          {step.durationMs !== undefined ? <span className="font-mono text-[0.7rem] text-fog">{formatDuration(step.durationMs)}</span> : null}
        </>
      }
    >
      {working ? (
        <p className="text-sm leading-6 text-mist">
          {persona.working}{" "}
          <span style={{ color: agent.accent }}>
            <TypingDots />
          </span>
          {lastTool ? <span className="mt-1 block font-mono text-xs text-cyan-200">→ {lastTool.tool}</span> : null}
        </p>
      ) : step.status === "failed" ? (
        <p className="text-sm leading-6 text-rose-200">I couldn&apos;t finish my part. {step.error}</p>
      ) : (
        <>
          <p className="text-sm leading-6 text-mist">{persona.done}</p>
          {step.agentId !== "report" && step.highlights?.length ? (
            <ul className="mt-2 space-y-1.5">
              {step.highlights.slice(0, 3).map((point, index) => (
                <li key={index} className="flex gap-2.5 text-sm leading-6 text-snow">
                  <span className="mt-2.5 size-1.5 shrink-0 rounded-full" style={{ backgroundColor: agent.accent }} aria-hidden="true" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {/* When this agent is the only one, its full work is the final answer NEWUS shows below. */}
          {step.output && !soloAnswer && step.agentId !== "report" ? (
            <details className="group mt-3">
              <summary className="cursor-pointer list-none text-xs font-medium text-cyan-200 transition hover:text-snow">
                <span className="group-open:hidden">Show {persona.name}&apos;s full work</span>
                <span className="hidden group-open:inline">Hide {persona.name}&apos;s full work</span>
              </summary>
              <div className="mt-3 rounded-xl border border-line/70 bg-ink-850 p-4">
                <Markdown source={step.output} />
              </div>
            </details>
          ) : null}
        </>
      )}
    </Bubble>
  );
}

/**
 * One exchange in the conversation. A task plays out as a team chat: NEWUS hands the
 * work out, each agent joins with its own bubble, and NEWUS gives the combined answer.
 */
export function ChatTurn({ run, onOpenExecution }: { run: RunRecord; onOpenExecution?: () => void }) {
  const view = useMemo(() => buildRunView(run), [run]);
  const [copied, setCopied] = useState(false);
  const direct = Boolean(view.plan?.directReply);
  const started = view.steps.filter((step) => step.status !== "pending");
  const solo = view.steps.length === 1;

  const copy = async () => {
    if (!run.output) return;
    try {
      await navigator.clipboard.writeText(run.output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access denied: nothing to do.
    }
  };

  const answerTools = (
    <>
      <Badge tone={ORIGIN_TONE[view.origin]}>{ORIGIN_TEXT[view.origin]}</Badge>
      {view.durationMs !== undefined ? <span className="font-mono text-[0.7rem] text-fog">{formatDuration(view.durationMs)}</span> : null}
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Copied" : "Copy this answer"}
        title={copied ? "Copied" : "Copy"}
        className="grid size-7 place-items-center rounded-lg border border-line text-mist transition hover:border-electric/60 hover:text-snow"
      >
        {copied ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
      </button>
    </>
  );

  return (
    <div className="space-y-3" data-turn>
      {/* The user's message */}
      <div className="animate-rise flex justify-end">
        <div className="max-w-[88%] rounded-2xl rounded-tr-md border border-iris/30 bg-iris/10 px-3.5 py-2.5 sm:px-4">
          {run.imageThumb ? (
            // A stored preview of the picture the user sent; next/image is for files served by the site.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={run.imageThumb} alt="The picture sent with this message" className="mb-2 ml-auto max-h-32 w-auto rounded-lg border border-iris/30" />
          ) : null}
          {run.fileName ? (
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-cyan-200">
              <ClipIcon className="size-3.5" />
              <span className="truncate">{run.fileName}</span>
            </p>
          ) : null}
          <p className="whitespace-pre-wrap break-words text-sm leading-6 text-snow">{run.task}</p>
          <p className="mt-1 text-right font-mono text-[0.65rem] text-fog">{formatClock(run.startedAt)}</p>
        </div>
      </div>

      {/* NEWUS: thinking, answering directly, or handing the work to the team */}
      {direct ? (
        <Bubble
          who="newus"
          name={NEWUS.name}
          role={NEWUS.role}
          color={NEWUS.accent}
          expression="happy"
          aside={answerTools}
          speech={{ id: speechId(run, "final"), text: toSpeech(run.output ?? "") }}
        >
          <Markdown source={run.output ?? ""} />
        </Bubble>
      ) : view.plan ? (
        <Bubble
          who="newus"
          name={NEWUS.name}
          role={NEWUS.role}
          color={NEWUS.accent}
          speech={{ id: speechId(run, "plan"), text: handoffLine(view.steps) }}
        >
          <p className="text-sm leading-6 text-snow">{handoffLine(view.steps)}</p>
          <ul className="mt-2 space-y-1">
            {view.steps.map((step) => (
              <li key={step.id} className="text-xs leading-5 text-fog">
                <span className="font-medium" style={{ color: AGENT_BY_ID[step.agentId].accent }}>
                  {AGENT_BY_ID[step.agentId].persona.name}
                </span>
                : {step.instruction}
              </li>
            ))}
          </ul>
        </Bubble>
      ) : run.status === "running" ? (
        <Bubble who="newus" name={NEWUS.name} role={NEWUS.role} color={NEWUS.accent} lively expression="thinking">
          <p className="text-sm leading-6 text-mist">
            Reading your message <TypingDots />
          </p>
        </Bubble>
      ) : null}

      {/* Each agent joins the conversation as it starts work */}
      {started.map((step) => (
        <AgentBubble key={step.id} step={step} soloAnswer={solo} speechKey={speechId(run, step.id)} />
      ))}

      {/* NEWUS: the combined answer, or what went wrong */}
      {!direct && run.output ? (
        <Bubble
          who="newus"
          name={NEWUS.name}
          role={NEWUS.role}
          color={NEWUS.accent}
          expression="happy"
          aside={answerTools}
          speech={{ id: speechId(run, "final"), text: toSpeech(`${wrapUpLine(view.steps)}\n${run.output}`, 900) }}
        >
          <p className="mb-3 text-sm leading-6 text-mist">{wrapUpLine(view.steps)}</p>
          <div className="rounded-xl border border-line/70 bg-ink-850/70 p-3 sm:p-4">
            <Markdown source={run.output} />
          </div>
          {onOpenExecution ? (
            <button type="button" onClick={onOpenExecution} className="mt-3 text-xs font-medium text-cyan-200 transition hover:text-snow">
              See every step the team took ({view.toolCalls} tool {view.toolCalls === 1 ? "call" : "calls"}) →
            </button>
          ) : null}
        </Bubble>
      ) : run.status === "cancelled" ? (
        <Bubble who="newus" name={NEWUS.name} role={NEWUS.role} color={NEWUS.accent}>
          <p className="text-sm leading-6 text-fog">You stopped this before the team finished.</p>
        </Bubble>
      ) : run.status === "failed" ? (
        <Bubble who="newus" name={NEWUS.name} role={NEWUS.role} color={NEWUS.accent} expression="worried">
          <p className="text-sm leading-6 text-rose-200">{run.error ?? "Something went wrong and no answer was produced."}</p>
        </Bubble>
      ) : null}
    </div>
  );
}
