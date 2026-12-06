import "server-only";
import type { Briefing, Note } from "@/lib/tools/research";
import type { AgentRunner } from "./types";

export const runResearchAgent: AgentRunner = async (ctx) => {
  const notes = await ctx.callTool<Note[]>("search_notes", { query: ctx.task });

  if (notes.length === 0) {
    return {
      title: "Research findings",
      output: [
        "The offline notes library has no entry that matches this task, and live web research is not connected in this version, so no findings can be reported.",
        "",
        "### How this topic would be researched",
        "- Define the question in one sentence and list the terms that describe it.",
        "- Gather three to five independent sources and note where they agree and disagree.",
        "- Separate established facts from opinion and from figures that need checking.",
      ].join("\n"),
      highlights: ["No matching material was found in the offline notes library for this topic."],
      simulated: true,
    };
  }

  const briefing = await ctx.callTool<Briefing>("summarise_findings", { notes });

  return {
    title: "Research findings",
    output: [
      `Matched ${notes.length} ${notes.length === 1 ? "entry" : "entries"} in the offline notes library: ${notes.map((n) => n.title).join(", ")}.`,
      "",
      briefing.text,
      "",
      "> Source: the offline notes library bundled with this project. Live web research is not connected in this version.",
    ].join("\n"),
    highlights: notes.map((note) => note.summary),
    simulated: briefing.simulated,
  };
};
