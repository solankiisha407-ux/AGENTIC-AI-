import "server-only";
import { extractHighlights } from "@/lib/llm/format";
import type { Briefing, Note } from "@/lib/tools/research";
import type { WebResult, WebSearchData } from "@/lib/tools/web";
import type { AgentOutput, AgentRunner } from "./types";

const NOTHING_FOUND: AgentOutput = {
  title: "Research findings",
  output: [
    "The offline notes library has no entry that matches this task, and neither web search nor an AI model is available to research it, so no findings can be reported.",
    "",
    "### How this topic would be researched",
    "- Define the question in one sentence and list the terms that describe it.",
    "- Gather three to five independent sources and note where they agree and disagree.",
    "- Separate established facts from opinion and from figures that need checking.",
  ].join("\n"),
  highlights: ["No matching material was found in the offline notes library for this topic."],
  origin: "simulated",
};

/** Makes a page title safe to use as link text. */
const linkText = (text: string) => text.replace(/[[\]]/g, "").trim();

export const runResearchAgent: AgentRunner = async (ctx) => {
  // A picture was sent: looking at it is the whole job.
  if (ctx.hasImage) {
    const seen = await ctx.callTool<Briefing>("look_at_image");
    return {
      title: "What the picture shows",
      output:
        seen.origin === "ai"
          ? [seen.text, "", `> Read from your picture by ${seen.model}. AI can misread small text and fine detail, so check anything important against the picture itself.`].join("\n")
          : seen.text,
      highlights: extractHighlights(seen.text),
      origin: seen.origin,
    };
  }

  const notes = await ctx.callTool<Note[]>("search_notes", { query: ctx.task });

  // Search the web when the plan asks for it. If the search fails, carry on without it.
  let web: WebResult[] = [];
  let webProblem: string | null = null;
  if (ctx.search) {
    try {
      web = (await ctx.callTool<WebSearchData>("web_search", { query: ctx.search })).results;
      if (web.length === 0) webProblem = "The web search returned no pages.";
    } catch (error) {
      webProblem = error instanceof Error ? error.message : "The web search failed.";
    }
  }

  // With nothing to read and no model to ask, there is nothing honest to report.
  if (notes.length === 0 && web.length === 0 && !ctx.live) return NOTHING_FOUND;

  const briefing = await ctx.callTool<Briefing>("summarise_findings", { notes, web });
  if (notes.length === 0 && web.length === 0 && briefing.origin !== "ai") return NOTHING_FOUND;

  const lines: string[] = [];
  if (web.length) {
    lines.push(`Searched the web for “${ctx.search}” and read ${web.length} ${web.length === 1 ? "page" : "pages"}.`);
  } else if (notes.length) {
    lines.push(`Matched ${notes.length} ${notes.length === 1 ? "entry" : "entries"} in the offline notes library: ${notes.map((n) => n.title).join(", ")}.`);
  } else {
    lines.push("No source matched this task, so the briefing below comes from the AI model's general knowledge.");
  }
  if (webProblem) lines.push(`Web search was not used: ${webProblem}`);
  lines.push("", briefing.text);

  if (web.length) {
    lines.push("", "### Sources", ...web.map((page, index) => `- [${index + 1}] [${linkText(page.title)}](${page.url}) (${page.site})`));
  }

  lines.push("");
  if (web.length) {
    lines.push(
      briefing.origin === "ai"
        ? `> Source: a live web search, summarised by ${briefing.model}. Web pages can be wrong or out of date, so open the links to check anything important.`
        : "> Source: a live web search. No AI model was used, so the extracts are listed as found.",
    );
  } else if (briefing.origin !== "ai") {
    lines.push("> Source: the offline notes library bundled with this project. No AI model was used.");
  } else if (notes.length) {
    lines.push(`> Source: the offline notes library bundled with this project, plus general knowledge of the AI model (${briefing.model}). The model's additions were not checked against external sources, so verify important facts.`);
  } else {
    lines.push(`> Source: general knowledge of the AI model (${briefing.model}). It was not checked against external sources, so verify important facts before relying on them.`);
  }

  return {
    title: "Research findings",
    output: lines.join("\n"),
    highlights: briefing.origin === "ai" || notes.length === 0 ? extractHighlights(briefing.text) : notes.map((note) => note.summary),
    origin: briefing.origin,
  };
};
