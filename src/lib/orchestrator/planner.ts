import { AGENTS } from "@/lib/agents/catalog";
import { parseJsonObject } from "@/lib/llm/format";
import type { LLMProvider } from "@/lib/llm/types";
import type { AgentId, Plan, PlanStep } from "./types";

/**
 * The planner decides which agents a task needs.
 * - Live mode: an AI model reads the task and the agent catalog and returns a plan as JSON.
 * - Mock mode, or if the model fails: keyword rules produce the plan.
 * Either way the same safety rules are applied afterwards (see finalisePlan).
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

const DEFAULT_INSTRUCTIONS: Record<AgentId, string> = {
  research: "Find background material related to the task and condense it into key points.",
  analyst: "Load the sales dataset, calculate descriptive statistics and measure the revenue trend.",
  marketing: "Calculate funnel metrics for each campaign, rank them and flag the ones needing attention.",
  writer: "Draft a structured document from the task and the findings gathered so far.",
  report: "Collect every agent's output and assemble one final report.",
};

/** Agents always run in this order so that later ones can use earlier results. */
const ORDER: AgentId[] = ["research", "analyst", "marketing", "writer", "report"];

interface Selection {
  reason: string;
  instruction?: string;
}

export function titleFromTask(task: string): string {
  const clean = task.trim().replace(/\s+/g, " ").replace(/[.?!]+$/, "");
  const short = clean.length > 100 ? `${clean.slice(0, 97).trimEnd()}…` : clean;
  return short.charAt(0).toUpperCase() + short.slice(1);
}

/** Keyword rules: the mock planner, and the fallback when the AI planner fails. */
function selectByRules(task: string): { selected: Map<AgentId, Selection>; notes: string[] } {
  const selected = new Map<AgentId, Selection>();
  const notes: string[] = [];

  const marketing = matches(task, "marketing");
  const analystStrong = matches(task, "analystStrong");
  const analystWeak = matches(task, "analystWeak");
  const research = matches(task, "research");
  const writer = matches(task, "writer");
  const report = matches(task, "report");

  if (research.length) selected.set("research", { reason: `The task mentions ${quote(research)}.` });
  if (analystStrong.length) {
    selected.set("analyst", { reason: `The task mentions ${quote(analystStrong)}.` });
  } else if (analystWeak.length && marketing.length === 0) {
    selected.set("analyst", { reason: `The task mentions ${quote(analystWeak)} and no other data source.` });
  }
  if (marketing.length) selected.set("marketing", { reason: `The task mentions ${quote(marketing)}.` });
  if (writer.length) selected.set("writer", { reason: `The task mentions ${quote(writer)}.` });
  if (report.length) selected.set("report", { reason: `The task mentions ${quote(report)}.` });

  if (selected.size === 0) {
    selected.set("research", { reason: "No specialist keyword was recognised, so the task starts with background research." });
    selected.set("writer", { reason: "A written answer is the default result." });
    notes.push("The task did not match a specialist, so it defaults to research followed by writing.");
  }
  return { selected, notes };
}

/** Asks the model for a plan. Returns null when the reply cannot be used. */
async function selectWithModel(
  task: string,
  llm: LLMProvider,
): Promise<{ selected: Map<AgentId, Selection>; objective?: string } | { error: string }> {
  const catalog = AGENTS.map((agent) => `- "${agent.id}": ${agent.name}. ${agent.description}`).join("\n");

  const result = await llm.complete({
    system:
      "You are the orchestrator of a multi-agent workspace. You decide which specialist agents a task needs. Reply with one JSON object and nothing else.",
    prompt: [
      "Available agents:",
      catalog,
      "",
      "Rules:",
      "- Choose only the agents the task really needs. One agent is fine.",
      '- "analyst" can only analyse the bundled fictional sales dataset (month, region, orders, units, revenue, returns).',
      '- "marketing" can only analyse the bundled fictional campaign dataset (spend, impressions, clicks, conversions, revenue).',
      '- Use "research" for general knowledge questions and background.',
      '- Use "writer" when the user wants prose such as a summary, article or email.',
      '- Use "report" when several agents contribute or the user asks for a report.',
      "",
      "Reply in exactly this JSON shape:",
      '{"objective": "one short sentence", "steps": [{"agentId": "research", "instruction": "what this agent should do for this task", "reason": "why it is needed"}]}',
      "",
      `Task: ${task}`,
    ].join("\n"),
    mockResponse: "",
    maxTokens: 1200,
    temperature: 0.1,
  });

  if (result.simulated) return { error: result.fallbackReason ?? "the model was unavailable" };

  const parsed = parseJsonObject(result.text) as { objective?: unknown; steps?: unknown } | null;
  if (!parsed || !Array.isArray(parsed.steps)) return { error: "the model's reply was not valid JSON" };

  const selected = new Map<AgentId, Selection>();
  for (const raw of parsed.steps as { agentId?: unknown; instruction?: unknown; reason?: unknown }[]) {
    const agentId = ORDER.find((id) => id === raw?.agentId);
    if (!agentId || selected.has(agentId)) continue;
    selected.set(agentId, {
      reason: typeof raw.reason === "string" && raw.reason.trim() ? raw.reason.trim().slice(0, 240) : "Selected by the AI planner.",
      instruction: typeof raw.instruction === "string" && raw.instruction.trim() ? raw.instruction.trim().slice(0, 300) : undefined,
    });
  }
  if (selected.size === 0) return { error: "the model did not choose any known agent" };

  return {
    selected,
    objective: typeof parsed.objective === "string" && parsed.objective.trim() ? parsed.objective.trim().slice(0, 160) : undefined,
  };
}

/** Rules that hold whoever made the selection, then ordering into steps. */
function finalisePlan(
  task: string,
  selected: Map<AgentId, Selection>,
  headline: string,
  notes: string[],
  objective?: string,
): Plan {
  const hasMaterial = selected.has("research") || selected.has("analyst") || selected.has("marketing");
  if (!hasMaterial) {
    selected.set("research", { reason: "The writing and reporting agents need source material to work from." });
    notes.push("Research was added because no agent would otherwise supply findings.");
  }
  if (selected.size >= 2 && !selected.has("report")) {
    selected.set("report", { reason: "More than one agent contributes, so their outputs need to be combined." });
    notes.push("The report agent was added to merge the outputs.");
  }

  const steps: PlanStep[] = ORDER.filter((agentId) => selected.has(agentId)).map((agentId, index) => {
    const choice = selected.get(agentId);
    return {
      id: `step-${index + 1}`,
      agentId,
      instruction: choice?.instruction ?? DEFAULT_INSTRUCTIONS[agentId],
      reason: choice?.reason ?? "",
    };
  });

  return {
    objective: objective ?? titleFromTask(task),
    reasoning: [`Selected ${steps.length} ${steps.length === 1 ? "agent" : "agents"} ${headline}.`, ...notes].join(" "),
    steps,
  };
}

export async function createPlan(task: string, llm: LLMProvider, chosen: AgentId[] = []): Promise<Plan> {
  // The user picked the agents by hand: respect that, and only apply the safety rules.
  if (chosen.length) {
    const selected = new Map<AgentId, Selection>(chosen.map((agentId) => [agentId, { reason: "Chosen by you." }]));
    return finalisePlan(task, selected, "chosen by you", []);
  }

  if (llm.live) {
    const attempt = await selectWithModel(task, llm);
    if (!("error" in attempt)) {
      return finalisePlan(task, attempt.selected, `with the AI planner (${llm.label}, ${llm.model})`, [], attempt.objective);
    }
    const rules = selectByRules(task);
    return finalisePlan(task, rules.selected, "using keyword rules", [
      `The AI planner could not be used (${attempt.error}), so keyword rules decided.`,
      ...rules.notes,
    ]);
  }

  const rules = selectByRules(task);
  return finalisePlan(task, rules.selected, "using keyword rules (mock planner)", rules.notes);
}
