import "server-only";
import type { Draft, Outline } from "@/lib/tools/writing";
import type { AgentRunner } from "./types";

export const runWriterAgent: AgentRunner = async (ctx) => {
  const outline = await ctx.callTool<Outline>("build_outline", { title: ctx.title });
  const draft = await ctx.callTool<Draft>("draft_document", { outline });

  return {
    title: "Written summary",
    output: draft.text,
    highlights: [`A ${outline.sections.length}-section draft was written from the available findings.`],
    simulated: draft.simulated,
  };
};
