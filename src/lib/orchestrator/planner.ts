import { AGENTS } from "@/lib/agents/catalog";
import { parseJsonObject, tidyModelMarkdown } from "@/lib/llm/format";
import type { LLMProvider } from "@/lib/llm/types";
import { formatHistory, type AgentId, type HistoryTurn, type Plan, type PlanStep } from "./types";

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
  research: ["research", "investigate", "explain", "what is", "what are", "how does", "how do", "overview", "background", "learn about", "search", "look up", "find out"],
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

/** Words that mean the answer depends on what is true right now, so it has to be looked up. */
const NEEDS_WEB =
  /\b(today|todays|tonight|tomorrow|yesterday|now|current|currently|latest|recent|recently|live|news|headline|price|prices|rate|rates|weather|forecast|score|stock|share price|this (week|month|year)|20[2-9]\d)\b/i;

/** Greetings, thanks and questions about NEWUS itself. Checked only on short messages. */
const SMALL_TALK =
  /^\W*(h+i+|he+y+|hell+o+|hola|namaste|yo|good (morning|afternoon|evening)|thanks?|thank you|how are you|who are you|what are you|what is your name|what can you (do|answer|help)|what do you do|help)\b/i;

/** True for conversation that is not a task. A greeting followed by real work still counts as a task. */
function isSmallTalk(task: string): boolean {
  const text = task.trim();
  if (text.length > 80 || !SMALL_TALK.test(text)) return false;
  return !Object.keys(KEYWORDS).some((group) => matches(text, group).length > 0);
}

/** What NEWUS can and cannot do, which depends on whether web search is switched on. */
const aboutNewus = (web: boolean) =>
  ABOUT_NEWUS.replace(
    "- Search the live internet, so I may not know recent news or prices.",
    web
      ? "- Open paywalled or private pages. Web results can also be wrong or out of date, so I link my sources."
      : "- Search the live internet. Web search has not been switched on for this site, so I may not know recent news or prices.",
  ).replace(
    "- **Answer questions and explain topics**, such as how something works or what a term means.",
    web
      ? "- **Answer questions and explain topics**, and **look up current information on the web** (prices, news, recent events), with links to the sources."
      : "- **Answer questions and explain topics**, such as how something works or what a term means.",
  );

const ABOUT_NEWUS = [
  "I'm NEWUS, the team lead of this workspace. I read what you ask, decide who on my team is needed, and combine their work into one answer.",
  "",
  "### My team",
  "- **Sage** does research and explains topics.",
  "- **Digit** analyses data.",
  "- **Pitch** evaluates marketing campaigns.",
  "- **Quill** writes.",
  "- **Atlas** assembles reports.",
  "",
  "### What I can help with",
  "- **Answer questions and explain topics**, such as how something works or what a term means.",
  "- **Analyse an Excel or CSV file you attach** with the paperclip button: what each column holds, totals and averages, trends over time, splits by category.",
  "- **Analyse the built-in sales dataset**: totals, averages, trends by month and region.",
  "- **Evaluate the built-in marketing campaigns**: click rate, conversion rate, cost per conversion, return on spend.",
  "- **Write** summaries, memos and emails based on what the agents find.",
  "- **Produce a full report** that combines several agents' work.",
  "- **Look at a picture** you paste or attach (a screenshot, photo or chart) and describe it or answer questions about it. This needs an AI provider that reads images, such as Google Gemini.",
  "- **Follow up** on earlier answers in this conversation, such as “make it shorter” or “write that as an email” (needs the AI model).",
  "",
  "### What I can't do yet",
  "- Search the live internet, so I may not know recent news or prices.",
  "- Read PDF, Word or old .xls files. From an Excel workbook I read the first sheet that has data.",
  "- Carry memory from one chat into another: each chat remembers only its own messages.",
  "",
  "Try: **Analyse the sales data and write a short memo for management**.",
].join("\n");

/** A message that only makes sense in the light of an earlier answer. */
const FOLLOW_UP =
  /^\W*(make (it|that|this)|rewrite|reword|shorten|shorter|longer|expand|simplify|translate|tell me more|more details?|continue|go on|again|what about|why\??$)|\b(that|above|previous|earlier)\b|\b(make|rewrite|turn|write|explain|summari[sz]e|shorten|translate|expand) (it|that|this)\b|\bthe (first|second|third|last) (point|one|part)\b/i;

function isFollowUp(task: string, history: HistoryTurn[]): boolean {
  return history.length > 0 && task.trim().length <= 120 && FOLLOW_UP.test(task);
}

const FOLLOW_UP_NEEDS_MODEL =
  "I remember our conversation, but working on an earlier answer (rewording, shortening, explaining further) needs the AI model, and it is not available right now. I can still run a fresh task, for example **Analyse the sales data**.";

/** The built-in conversational reply, used in mock mode and when the model is unavailable. */
function offlineReply(task: string, web: boolean): string {
  if (/^\W*(thanks?|thank you)\b/i.test(task.trim())) {
    return "You're welcome. Ask me another question or give me a task whenever you're ready.";
  }
  if (/^\W*how are you\b/i.test(task.trim())) {
    return `Ready to work. ${aboutNewus(web)}`;
  }
  return `Hi! ${aboutNewus(web)}`;
}

const directPlan = (reply: string, origin: "ai" | "simulated"): Plan => ({
  objective: "Conversation",
  reasoning: "This is conversation, not a task, so the orchestrator answered by itself without calling any agent.",
  steps: [],
  directReply: reply,
  directOrigin: origin,
});

const FILE_INSTRUCTION = "Work out what each column of the attached file holds, calculate statistics and look for trends and patterns.";

/** Agents always run in this order so that later ones can use earlier results. */
const ORDER: AgentId[] = ["research", "analyst", "marketing", "writer", "report"];

interface Selection {
  reason: string;
  instruction?: string;
  /** Research only: a web search query. */
  search?: string;
}

export function titleFromTask(task: string): string {
  const clean = task.trim().replace(/\s+/g, " ").replace(/[.?!]+$/, "");
  const short = clean.length > 100 ? `${clean.slice(0, 97).trimEnd()}…` : clean;
  return short.charAt(0).toUpperCase() + short.slice(1);
}

/** What the planner is told about an attached file. */
export interface FileInfo {
  name: string;
  columns: string[];
}

/** Keyword rules: the mock planner, and the fallback when the AI planner fails. */
function selectByRules(task: string, file?: FileInfo, web = false): { selected: Map<AgentId, Selection>; notes: string[] } {
  const selected = new Map<AgentId, Selection>();
  const notes: string[] = [];

  const marketing = matches(task, "marketing");
  const analystStrong = matches(task, "analystStrong");
  const analystWeak = matches(task, "analystWeak");
  const research = matches(task, "research");
  const writer = matches(task, "writer");
  const report = matches(task, "report");

  if (research.length) selected.set("research", { reason: `The task mentions ${quote(research)}.` });
  // A question about something current goes to Research with a web search, when search is available.
  if (web && !file && NEEDS_WEB.test(task)) {
    selected.set("research", {
      reason: "The task asks about something current, so it needs a web search.",
      instruction: "Search the web for current information that answers the task, and cite the sources.",
      search: task.trim().replace(/\s+/g, " ").slice(0, 200),
    });
  }
  if (analystStrong.length) {
    selected.set("analyst", { reason: `The task mentions ${quote(analystStrong)}.` });
  } else if (analystWeak.length && marketing.length === 0) {
    selected.set("analyst", { reason: `The task mentions ${quote(analystWeak)} and no other data source.` });
  }
  if (marketing.length) selected.set("marketing", { reason: `The task mentions ${quote(marketing)}.` });
  if (writer.length) selected.set("writer", { reason: `The task mentions ${quote(writer)}.` });
  if (report.length) selected.set("report", { reason: `The task mentions ${quote(report)}.` });

  // An attached file is for the Data Analyst, whatever words the message uses.
  if (file) {
    selected.set("analyst", { reason: `A file is attached (${file.name}).`, instruction: FILE_INSTRUCTION });
    notes.push("The Data Analyst was included because a file is attached.");
    // A question about the file ("what are the trends?") is not a request for background research.
    if (!/(research|investigate|background)/i.test(task)) selected.delete("research");
  }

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
  history: HistoryTurn[],
  file?: FileInfo,
  web = false,
): Promise<{ selected: Map<AgentId, Selection>; objective?: string; model?: string } | { reply: string } | { error: string }> {
  const catalog = AGENTS.map((agent) => `- "${agent.id}": ${agent.name}. ${agent.description}`).join("\n");

  const result = await llm.complete({
    system:
      "You are NEWUS, the orchestrator of a multi-agent workspace. You decide which specialist agents a message needs, or answer it yourself when it is only conversation. Reply with one JSON object and nothing else.",
    prompt: [
      "Available agents:",
      catalog,
      "",
      "Rules:",
      "- Choose only the agents the task really needs. One agent is fine.",
      file
        ? `- The user attached a file named "${file.name}" with these columns: ${file.columns.slice(0, 30).join(", ")}. "analyst" will analyse this file. Include "analyst" unless the message is only conversation.`
        : '- "analyst" can only analyse the bundled fictional sales dataset (month, region, orders, units, revenue, returns).',
      '- "marketing" can only analyse the bundled fictional campaign dataset (spend, impressions, clicks, conversions, revenue).',
      '- Use "research" for general knowledge questions and background.',
      ...(web
        ? [
            `- "research" can search the live web. Today's date is ${new Date().toISOString().slice(0, 10)}. When the answer depends on current or recent information (prices, rates, news, weather, scores, events, anything "today" or "latest"), or on specific facts worth checking, add a "search" field to the research step holding a short, specific web search query (for example "gold price per 10 grams India today"). Leave "search" out for timeless explanations.`,
            "- A question that needs current information is a task for research, never conversation. Do not answer it yourself and do not say you cannot access the internet.",
          ]
        : [
            "- You have no web search. For a question that needs current information (today's prices, news, weather), answer yourself: say you can't look things up online right now because web search has not been switched on, and offer what you can do instead.",
          ]),
      '- Use "writer" when the user wants prose such as a summary, article or email.',
      '- Use "report" when several agents contribute or the user asks for a report.',
      "",
      "Conversation:",
      "- If the message is a greeting, small talk, thanks, or a question about who you are or what you can do, use no agents and answer it yourself.",
      '- In that case reply in this JSON shape: {"reply": "your answer", "steps": []}',
      "- Write the answer as NEWUS, a friendly team lead talking to a colleague: natural, warm and brief (under 110 words). Answer what was actually said. Small talk gets small talk back, with a light touch of personality.",
      "- Do not recite your abilities or describe what an orchestrator is unless the user asks what you can do or who you are.",
      "- For a list, put each item on its own line starting with '- ' (use \\n for line breaks inside the JSON string).",
      "- Only state abilities from these facts about yourself:",
      aboutNewus(web),
      "",
      "For a real task, reply in exactly this JSON shape:",
      web
        ? '{"objective": "one short sentence", "steps": [{"agentId": "research", "instruction": "what this agent should do for this task", "reason": "why it is needed", "search": "optional web search query, research only"}]}'
        : '{"objective": "one short sentence", "steps": [{"agentId": "research", "instruction": "what this agent should do for this task", "reason": "why it is needed"}]}',
      "",
      ...(history.length
        ? [
            "Follow-ups:",
            "- The new message may refer to the conversation below (words like it, that, the second point). Use the conversation to work out what the user means.",
            '- To reword, shorten, lengthen, translate or reformat an earlier answer, use the "writer" agent alone.',
            '- To explain part of an earlier answer in more depth, use the "research" agent alone.',
            "- Agents can read the conversation, but write each instruction so that it is complete by itself: say what the words it or that stand for.",
            "- A short question about the conversation itself (for example what was asked earlier) you may answer yourself with the reply shape.",
            "",
            "Conversation so far (oldest first):",
            formatHistory(history),
            "",
          ]
        : []),
      `Task: ${task}`,
    ].join("\n"),
    mockResponse: "",
    maxTokens: 1400,
    temperature: 0.1,
  });

  if (result.simulated) return { error: result.fallbackReason ?? "the model was unavailable" };

  const parsed = parseJsonObject(result.text) as { objective?: unknown; steps?: unknown; reply?: unknown } | null;
  if (!parsed) return { error: "the model's reply was not valid JSON" };

  const noSteps = !Array.isArray(parsed.steps) || parsed.steps.length === 0;
  if (noSteps && typeof parsed.reply === "string" && parsed.reply.trim()) {
    return { reply: tidyModelMarkdown(parsed.reply) };
  }
  if (!Array.isArray(parsed.steps)) return { error: "the model's reply was not valid JSON" };

  const selected = new Map<AgentId, Selection>();
  for (const raw of parsed.steps as { agentId?: unknown; instruction?: unknown; reason?: unknown; search?: unknown }[]) {
    const agentId = ORDER.find((id) => id === raw?.agentId);
    if (!agentId || selected.has(agentId)) continue;
    selected.set(agentId, {
      reason: typeof raw.reason === "string" && raw.reason.trim() ? raw.reason.trim().slice(0, 240) : "Selected by the AI planner.",
      instruction: typeof raw.instruction === "string" && raw.instruction.trim() ? raw.instruction.trim().slice(0, 300) : undefined,
      search:
        web && agentId === "research" && typeof raw.search === "string" && raw.search.trim().length > 1
          ? raw.search.trim().replace(/\s+/g, " ").slice(0, 200)
          : undefined,
    });
  }
  if (selected.size === 0) return { error: "the model did not choose any known agent" };

  return {
    selected,
    objective: typeof parsed.objective === "string" && parsed.objective.trim() ? parsed.objective.trim().slice(0, 160) : undefined,
    // The model that actually answered, which is a backup provider's when the primary failed.
    model: result.model,
  };
}

/** Rules that hold whoever made the selection, then ordering into steps. */
function finalisePlan(
  task: string,
  selected: Map<AgentId, Selection>,
  headline: string,
  notes: string[],
  objective?: string,
  /** True when the writer can work from earlier answers in the conversation instead of new findings. */
  writerHasConversation = false,
): Plan {
  const hasMaterial = selected.has("research") || selected.has("analyst") || selected.has("marketing");
  const writerAlone = writerHasConversation && selected.has("writer") && !selected.has("report");
  if (!hasMaterial && !writerAlone) {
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
      ...(choice?.search ? { search: choice.search } : {}),
    };
  });

  return {
    objective: objective ?? titleFromTask(task),
    reasoning: [`Selected ${steps.length} ${steps.length === 1 ? "agent" : "agents"} ${headline}.`, ...notes].join(" "),
    steps,
  };
}

export async function createPlan(
  task: string,
  llm: LLMProvider,
  chosen: AgentId[] = [],
  history: HistoryTurn[] = [],
  file?: FileInfo,
  web = false,
  hasImage = false,
): Promise<Plan> {
  // A picture goes straight to Sage, who is the one that can look at it.
  if (hasImage && chosen.length === 0) {
    const selected = new Map<AgentId, Selection>([
      ["research", { reason: "A picture was sent with this message.", instruction: "Look at the picture and answer what was asked about it." }],
    ]);
    return finalisePlan(task, selected, "because a picture was attached", []);
  }

  // The user picked the agents by hand: respect that, and only apply the safety rules.
  if (chosen.length) {
    const selected = new Map<AgentId, Selection>(
      chosen.map((agentId) => [
        agentId,
        { reason: "Chosen by you.", instruction: file && agentId === "analyst" ? FILE_INSTRUCTION : undefined },
      ]),
    );
    return finalisePlan(task, selected, "chosen by you", []);
  }

  if (llm.live) {
    const attempt = await selectWithModel(task, llm, history, file, web);
    if ("reply" in attempt) return directPlan(attempt.reply, "ai");
    if (!("error" in attempt)) {
      return finalisePlan(
        task,
        attempt.selected,
        `with the AI planner (${attempt.model?.includes("backup") ? attempt.model : `${llm.label}, ${attempt.model ?? llm.model}`})`,
        history.length ? [`It read ${history.length} earlier ${history.length === 1 ? "message" : "messages"} from this conversation.`] : [],
        attempt.objective,
        history.length > 0,
      );
    }
    if (isSmallTalk(task)) return directPlan(offlineReply(task, web), "simulated");
    if (isFollowUp(task, history) && !file) return directPlan(FOLLOW_UP_NEEDS_MODEL, "simulated");
    const rules = selectByRules(task, file, web);
    return finalisePlan(task, rules.selected, "using keyword rules", [
      `The AI planner could not be used (${attempt.error}), so keyword rules decided.`,
      ...rules.notes,
    ]);
  }

  if (isSmallTalk(task)) return directPlan(offlineReply(task, web), "simulated");
  if (isFollowUp(task, history) && !file) return directPlan(FOLLOW_UP_NEEDS_MODEL, "simulated");
  const rules = selectByRules(task, file, web);
  return finalisePlan(task, rules.selected, "using keyword rules (mock planner)", rules.notes);
}
