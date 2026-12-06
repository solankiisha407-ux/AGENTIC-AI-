import type { AgentId, Plan, PlanStep } from "./types";

/**
 * Mock-mode planner. It reads the task with keyword rules and decides which agents
 * are needed and in what order. When an AI provider is connected, this function is
 * the one piece that gets replaced by a model call returning the same Plan shape.
 */

const KEYWORDS: Record<string, string[]> = {
  marketing: ["campaign", "marketing", "conversion", "roas", "ctr", "cpa", "ad", "advertising", "channel"],
  analystStrong: ["sales", "revenue", "dataset", "csv", "excel", "statistic", "stat", "trend", "region"],
  analystWeak: ["data", "analyse", "analyze", "analysis"],
  research: ["research", "investigate", "explain", "what is", "what are", "how does", "how do", "overview", "background", "learn about"],
  writer: ["write", "draft", "article", "blog", "summary", "summarise", "summarize", "document", "memo", "essay"],
  report: ["report"],
};

function matches(task: string, group: string): string[] {
  return KEYWORDS[group].filter((keyword) => new RegExp(`\\b${keyword}s?\\b`, "i").test(task));
}

const quote = (words: string[]) => words.map((word) => `“${word}”`).join(", ");

const INSTRUCTIONS: Record<AgentId, string> = {
  research: "Find background material related to the task and condense it into key points.",
  analyst: "Load the sales dataset, calculate descriptive statistics and measure the revenue trend.",
  marketing: "Calculate funnel metrics for each campaign, rank them and flag the ones needing attention.",
  writer: "Draft a structured document from the task and the findings gathered so far.",
  report: "Collect every agent's output and assemble one final report.",
};

/** Agents always run in this order so that later ones can use earlier results. */
const ORDER: AgentId[] = ["research", "analyst", "marketing", "writer", "report"];

export function titleFromTask(task: string): string {
  const clean = task.trim().replace(/\s+/g, " ").replace(/[.?!]+$/, "");
  const short = clean.length > 100 ? `${clean.slice(0, 97).trimEnd()}…` : clean;
  return short.charAt(0).toUpperCase() + short.slice(1);
}

export function createPlan(task: string): Plan {
  const selected = new Map<AgentId, string>();

  const marketing = matches(task, "marketing");
  const analystStrong = matches(task, "analystStrong");
  const analystWeak = matches(task, "analystWeak");
  const research = matches(task, "research");
  const writer = matches(task, "writer");
  const report = matches(task, "report");

  if (research.length) selected.set("research", `The task mentions ${quote(research)}.`);
  if (analystStrong.length) {
    selected.set("analyst", `The task mentions ${quote(analystStrong)}.`);
  } else if (analystWeak.length && marketing.length === 0) {
    selected.set("analyst", `The task mentions ${quote(analystWeak)} and no other data source.`);
  }
  if (marketing.length) selected.set("marketing", `The task mentions ${quote(marketing)}.`);
  if (writer.length) selected.set("writer", `The task mentions ${quote(writer)}.`);
  if (report.length) selected.set("report", `The task mentions ${quote(report)}.`);

  const notes: string[] = [];

  if (selected.size === 0) {
    selected.set("research", "No specialist keyword was recognised, so the task starts with background research.");
    selected.set("writer", "A written answer is the default result.");
    notes.push("The task did not match a specialist, so it defaults to research followed by writing.");
  }

  const hasMaterial = selected.has("research") || selected.has("analyst") || selected.has("marketing");
  if (!hasMaterial) {
    selected.set("research", "The writing and reporting agents need source material to work from.");
    notes.push("Research was added because no agent would otherwise supply findings.");
  }

  if (selected.size >= 2 && !selected.has("report")) {
    selected.set("report", "More than one agent contributes, so their outputs need to be combined.");
    notes.push("The report agent was added to merge the outputs.");
  }

  const steps: PlanStep[] = ORDER.filter((agentId) => selected.has(agentId)).map((agentId, index) => ({
    id: `step-${index + 1}`,
    agentId,
    instruction: INSTRUCTIONS[agentId],
    reason: selected.get(agentId) ?? "",
  }));

  return {
    objective: titleFromTask(task),
    reasoning: [
      `Selected ${steps.length} ${steps.length === 1 ? "agent" : "agents"} using keyword rules (mock planner).`,
      ...notes,
    ].join(" "),
    steps,
  };
}
