import "server-only";
import type { Collected, CompiledReport } from "@/lib/tools/report";
import type { AgentRunner } from "./types";

export const runReportAgent: AgentRunner = async (ctx) => {
  const collected = await ctx.callTool<Collected>("collect_outputs");
  const report = await ctx.callTool<CompiledReport>("compile_report", { collected, title: ctx.title });

  return {
    title: "Final report",
    output: report.text,
    highlights: collected.highlights,
    simulated: collected.sections.some((section) => section.simulated),
  };
};
