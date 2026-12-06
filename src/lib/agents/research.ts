import "server-only";
import { extractHighlights } from "@/lib/llm/format";
import type { Briefing, Note } from "@/lib/tools/research";
import type { AgentOutput, AgentRunner } from "./types";

const NOTHING_FOUND: AgentOutput = {
  title: "Research findings",
  output: [
    "The offline notes library has no entry that matches this task, and no AI model is available to research it, so no findings can be reported.",
    "",
    "### How this topic would be researched",
    "- Define the question in one sentence and list the terms that describe it.",
    "- Gather three to five independent sources and note where they agree and disagree.",
    "- Separate established facts from opinion and from figures that need checking.",
  ].join("\n"),
  highlights: ["No matching material was found in the offline notes library for this topic."],
  origin: "simulated",
};

export const runResearchAgent: AgentRunner = async (ctx) => {
  const notes = await ctx.callTool<Note[]>("search_notes", { query: ctx.task });

  // Without notes there is nothing to condense, unless a live model can answer from its own knowledge.
  if (notes.length === 0 && !ctx.live) return NOTHING_FOUND;

  const briefing = await ctx.callTool<Briefing>("summarise_findings", { notes });
  if (notes.length === 0 && briefing.origin !== "ai") return NOTHING_FOUND;

  const intro = notes.length
    ? `Matched ${notes.length} ${notes.length === 1 ? "entry" : "entries"} in the offline notes library: ${notes.map((n) => n.title).join(", ")}.`
    : "No entry in the offline notes library matched this task, so the briefing below comes from the AI model's general knowledge.";

  let source: string;
  if (briefing.origin !== "ai") {
    source = "> Source: the offline notes library bundled with this project. No AI model was used.";
  } else if (notes.length) {
    source = `> Source: the offline notes library bundled with this project, plus general knowledge of the AI model (${briefing.model}). The model's additions were not checked against external sources, so verify important facts.`;
  } else {
    source = `> Source: general knowledge of the AI model (${briefing.model}). It was not checked against external sources, so verify important facts before relying on them.`;
  }

  return {
    title: "Research findings",
    output: [intro, "", briefing.text, "", source].join("\n"),
    highlights: notes.length ? notes.map((note) => note.summary) : extractHighlights(briefing.text),
    origin: briefing.origin,
  };
};
