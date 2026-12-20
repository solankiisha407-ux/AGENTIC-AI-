// Agent and tool metadata. Pure data, so pages can import it without pulling in server code.
import type { AgentId } from "@/lib/orchestrator/types";

export interface ToolInfo {
  name: string;
  description: string;
  /**
   * "computed": the tool really runs code on the sample data.
   * "model": the tool asks the AI model. In mock mode a template stands in for the model.
   * "web": the tool fetches live information from the internet, when a search key is set.
   */
  kind: "computed" | "model" | "web";
}

/** The character an agent plays in the conversation. */
export interface Persona {
  /** The character's name, e.g. "Sage". */
  name: string;
  /** A few words of personality. */
  trait: string;
  /** What the character says when it starts work, and when it reports back. */
  working: string;
  done: string;
}

export interface AgentInfo {
  id: AgentId;
  persona: Persona;
  name: string;
  role: string;
  description: string;
  capabilities: string[];
  tools: ToolInfo[];
  accent: string;
  sampleTask: string;
}

export const AGENTS: AgentInfo[] = [
  {
    id: "research",
    persona: {
      name: "Sage",
      trait: "Curious and thorough. Never takes the first answer for granted.",
      working: "Let me look into that.",
      done: "Here's what I found.",
    },
    name: "Research Agent",
    role: "Finds and condenses background knowledge",
    description:
      "Looks things up. With web search switched on it searches the internet for current information and cites its sources; otherwise it uses the offline notes library and the AI model’s general knowledge.",
    capabilities: ["Live web search", "Cited sources", "Reads pictures", "Key-point summaries"],
    tools: [
      {
        name: "search_notes",
        description: "Ranks the offline notes library against the task by keyword overlap.",
        kind: "computed",
      },
      {
        name: "web_search",
        description: "Searches the internet for current information and returns the top pages.",
        kind: "web",
      },
      {
        name: "look_at_image",
        description: "Shows a picture you paste or attach to an AI model that can read images.",
        kind: "model",
      },
      {
        name: "summarise_findings",
        description: "Asks the AI model to turn the web pages, the matched notes or its own knowledge into a briefing.",
        kind: "model",
      },
    ],
    accent: "#a78bfa",
    sampleTask: "Research how multi-agent orchestration works and summarise the key ideas",
  },
  {
    id: "analyst",
    persona: {
      name: "Digit",
      trait: "Precise and calm. Happiest inside a spreadsheet.",
      working: "Running the numbers.",
      done: "The numbers are in.",
    },
    name: "Data Analyst Agent",
    role: "Turns tabular data into statistics and trends",
    description:
      "Analyses an Excel or CSV file you attach, or the built-in sales sample. Works out what each column holds, calculates statistics, and looks for trends, category splits and relationships.",
    capabilities: ["Your own Excel and CSV files", "Descriptive statistics", "Trend detection", "Group comparison"],
    tools: [
      {
        name: "load_dataset",
        description: "Reads the attached Excel or CSV file, or the fictional sales sample when no file is attached.",
        kind: "computed",
      },
      {
        name: "compute_statistics",
        description: "Calculates sum, mean, median, min, max and standard deviation per numeric column.",
        kind: "computed",
      },
      {
        name: "profile_columns",
        description: "Works out whether each column of an attached file holds numbers, dates or text.",
        kind: "computed",
      },
      {
        name: "find_patterns",
        description: "Looks for a split by category, a trend over time and linked columns in an attached file.",
        kind: "computed",
      },
      {
        name: "detect_trend",
        description: "For the sales sample: fits a straight line to monthly revenue and compares regions.",
        kind: "computed",
      },
    ],
    accent: "#5b8cff",
    sampleTask: "Analyse the sales data and identify trends by month and region",
  },
  {
    id: "marketing",
    persona: {
      name: "Pitch",
      trait: "Energetic and direct. Always chasing the best return.",
      working: "Checking how the campaigns performed.",
      done: "Here's how the campaigns stack up.",
    },
    name: "Marketing Agent",
    role: "Scores campaign performance",
    description:
      "Reads the fictional campaign dataset, calculates funnel metrics for each campaign and ranks them with recommendations.",
    capabilities: ["Click-through rate", "Conversion rate", "Cost per acquisition", "Return on ad spend"],
    tools: [
      {
        name: "load_campaigns",
        description: "Reads and parses the fictional campaign CSV.",
        kind: "computed",
      },
      {
        name: "campaign_metrics",
        description: "Calculates CTR, conversion rate, CPA and ROAS for each campaign.",
        kind: "computed",
      },
      {
        name: "rank_campaigns",
        description: "Ranks campaigns by return on ad spend and flags ones needing attention.",
        kind: "computed",
      },
    ],
    accent: "#22d3ee",
    sampleTask: "Evaluate marketing campaign performance and calculate conversion rates",
  },
  {
    id: "writer",
    persona: {
      name: "Quill",
      trait: "A calm wordsmith who likes things clear and short.",
      working: "Drafting this now.",
      done: "The draft is ready.",
    },
    name: "Content Writer Agent",
    role: "Drafts structured documents",
    description:
      "Builds an outline from the task and the findings of earlier agents, then drafts a structured document around it.",
    capabilities: ["Outlines", "Structured drafts", "Summaries"],
    tools: [
      {
        name: "build_outline",
        description: "Chooses document sections based on the task and available findings.",
        kind: "computed",
      },
      {
        name: "draft_document",
        description: "Asks the AI model to write the document from the outline and findings.",
        kind: "model",
      },
    ],
    accent: "#818cf8",
    sampleTask: "Write a short summary document about agentic AI",
  },
  {
    id: "report",
    persona: {
      name: "Atlas",
      trait: "Organised and steady. Ties everyone's work together.",
      working: "Pulling everyone's work together.",
      done: "It's all in one report now.",
    },
    name: "Report Generator Agent",
    role: "Combines every agent's work into one report",
    description:
      "Collects the outputs of the agents that ran before it and assembles a single report with an executive summary and a method note.",
    capabilities: ["Output collection", "Executive summary", "Report assembly"],
    tools: [
      {
        name: "collect_outputs",
        description: "Gathers the results and headline findings from earlier agents.",
        kind: "computed",
      },
      {
        name: "compile_report",
        description: "Assembles the final report document.",
        kind: "computed",
      },
    ],
    accent: "#5eead4",
    sampleTask: "Create a full report on sales and marketing campaign performance",
  },
];

/** NEWUS itself: the orchestrator, and the one who talks to the user. */
export const NEWUS = { name: "NEWUS", role: "Team lead", accent: "#8b5cf6" } as const;

/** "Research Agent" → "Research". */
export const shortRole = (agent: AgentInfo) => agent.name.replace(" Agent", "");

/** "Sage (Research)": how an agent is named in logs and status lines. */
export const whoIs = (agent: AgentInfo) => `${agent.persona.name} (${shortRole(agent)})`;

export const AGENT_BY_ID: Record<AgentId, AgentInfo> = Object.fromEntries(
  AGENTS.map((agent) => [agent.id, agent]),
) as Record<AgentId, AgentInfo>;

export const SAMPLE_TASKS: string[] = [
  "Hi NEWUS, what can you do?",
  "Analyse the sales data, evaluate marketing campaign performance and create a full report",
  "Research how multi-agent orchestration works and write a short summary",
  "Which marketing campaigns have the best conversion rates and return on spend?",
  "Identify the revenue trend by month and region in the sales dataset",
];
