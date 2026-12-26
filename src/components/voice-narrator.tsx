"use client";

import { useEffect, useRef } from "react";
import { AGENT_BY_ID } from "@/lib/agents/catalog";
import { handoffLine, wrapUpLine } from "@/lib/agents/lines";
import type { RunEvent, RunRecord } from "@/lib/orchestrator/types";
import { say, stopSpeaking, toSpeech } from "@/lib/voice";

/** The id a chat bubble and the narrator both use for "this part of this exchange". */
export const speechId = (run: RunRecord, part: string) => `${run.startedAt}:${part}`;

function narrate(event: RunEvent, run: RunRecord) {
  const steps = run.events.flatMap((entry) => (entry.type === "plan_created" ? entry.plan.steps : []));

  switch (event.type) {
    case "plan_created":
      // Conversation: NEWUS answers by itself. A task: NEWUS hands it to the team by name.
      if (event.plan.directReply) say("newus", toSpeech(event.plan.directReply), speechId(run, "final"));
      else say("newus", handoffLine(event.plan.steps), speechId(run, "plan"));
      break;
    case "agent_completed": {
      // Each agent reports in its own voice: its line, then its two main findings.
      const { persona } = AGENT_BY_ID[event.agentId];
      const findings = event.agentId === "report" ? [] : (event.highlights ?? []).slice(0, 2);
      say(event.agentId, toSpeech([persona.done, ...findings].join("\n"), 420), speechId(run, event.stepId));
      break;
    }
    case "agent_failed":
      say(event.agentId, "I couldn't finish my part.", speechId(run, event.stepId));
      break;
    case "run_completed":
      // After a direct reply there is nothing to add; after a task, NEWUS wraps up.
      if (steps.length) say("newus", `${wrapUpLine(steps)} The full answer is on screen.`, speechId(run, "final"));
      break;
    case "run_failed":
      say("newus", "Something went wrong, and I couldn't get you an answer.", speechId(run, "final"));
      break;
  }
}

/**
 * Listens to the run in progress and speaks each new step. Lives at the top of the app,
 * so the team keeps talking while you look at another page.
 */
export function VoiceNarrator({ run, enabled }: { run: RunRecord | null; enabled: boolean }) {
  const heard = useRef({ run: 0, events: 0 });

  useEffect(() => {
    if (!run) return;
    // A new message: forget the last one and stop anyone still talking about it.
    if (heard.current.run !== run.startedAt) {
      heard.current = { run: run.startedAt, events: 0 };
      if (enabled) stopSpeaking();
    }
    const fresh = run.events.slice(heard.current.events);
    heard.current.events = run.events.length;
    // Steps that happened while voice was off are skipped, not replayed later.
    if (enabled) for (const event of fresh) narrate(event, run);
  }, [run, enabled]);

  return null;
}
