import "server-only";
import type { Collected, CompiledReport } from "@/lib/tools/report";
import { combineOrigins } from "@/lib/tools/types";
import type { AgentRunner } from "./types";

export const runReportAgent: AgentRunner = async (ctx) => {
  const collected = await ctx.callTool<Collected>("collect_outputs");
  const report = await ctx.callTool<CompiledReport>("compile_report", { collected, title: ctx.title });

  return {
    title: "Final report",
    output: report.text,
    highlights: collected.highlights,
    // The report itself is assembled by code; its label follows what it contains.
    origin: combineOrigins(collected.sections.map((section) => section.origin)),
  };
};
