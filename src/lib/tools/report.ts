import "server-only";
import { AGENT_BY_ID } from "@/lib/agents/catalog";
import type { Origin } from "@/lib/llm/types";
import type { AgentResult, ToolImpl } from "./types";

const ORIGIN_TEXT: Record<Origin, string> = {
  computed: "Computed from sample data",
  ai: "Written by an AI model",
  simulated: "Simulated with a template",
};

export interface Collected {
  sections: AgentResult[];
  highlights: string[];
}

export interface CompiledReport {
  text: string;
}

export const collectOutputs: ToolImpl = async (_input, env) => {
  if (env.previous.length === 0) throw new Error("No agent outputs are available to collect.");
  const data: Collected = {
    sections: env.previous,
    highlights: env.previous.filter((r) => r.agentId !== "writer").flatMap((r) => r.highlights.slice(0, 2)),
  };
  return {
    summary: `Collected ${data.sections.length} agent outputs and ${data.highlights.length} headline findings`,
    data,
  };
};

export const compileReport: ToolImpl = async (input, env) => {
  const collected = input.collected as Collected | undefined;
  if (!collected?.sections) throw new Error("compile_report needs the output of collect_outputs.");
  const title = String(input.title ?? "Report");

  const lines: string[] = [`# ${title}`, "", "## Executive summary"];
  lines.push(...collected.highlights.map((point) => `- ${point}`));

  for (const section of collected.sections) {
    lines.push("", `## ${section.title}`, "", section.output);
  }

  lines.push(
    "",
    "## How this report was produced",
    "",
    "| Agent | Contribution | Content type |",
    "| --- | --- | --- |",
    ...collected.sections.map(
      (section) =>
        `| ${AGENT_BY_ID[section.agentId].name} | ${section.title} | ${ORIGIN_TEXT[section.origin]} |`,
    ),
    "",
    `> Produced in ${env.llm.live ? `live mode with ${env.llm.label} (${env.llm.model})` : "mock mode"}. All datasets are fictional samples bundled with the project.`,
  );

  const data: CompiledReport = { text: lines.join("\n") };
  return { summary: `Assembled a report with ${collected.sections.length + 2} sections`, data };
};
