import "server-only";
import { AGENT_BY_ID } from "@/lib/agents/catalog";
import { tidyModelMarkdown } from "@/lib/llm/format";
import type { Origin } from "@/lib/llm/types";
import { formatHistory } from "@/lib/orchestrator/types";
import type { ToolImpl } from "./types";

export interface Outline {
  title: string;
  sections: string[];
}

export interface Draft {
  text: string;
  origin: Origin;
  model?: string;
}

/** How much of each earlier agent's output is passed to the model. */
const FINDINGS_LIMIT = 3500;

export const buildOutline: ToolImpl = async (input, env) => {
  const title = String(input.title ?? "Untitled document");
  const sections = [
    "Introduction",
    ...(env.previous.length > 1 ? ["Key points"] : []),
    ...(env.previous.length ? env.previous.map((result) => result.title) : ["Proposed structure"]),
    "Recommended next steps",
  ];
  const data: Outline = { title, sections };
  return { summary: `Outlined ${sections.length} sections`, data };
};

export const draftDocument: ToolImpl = async (input, env) => {
  const outline = input.outline as Outline | undefined;
  if (!outline?.sections) throw new Error("draft_document needs the outline from build_outline.");

  // Template used in mock mode, and as the fallback if the model call fails.
  const contributors = env.previous.map((result) => AGENT_BY_ID[result.agentId].name);
  const lines: string[] = ["### Introduction"];

  if (env.previous.length) {
    lines.push(
      `This document answers the request “${env.task}”. It draws on work by the ${contributors.join(" and the ")}.`,
    );
    // With a single contributor the key points would only repeat its section below.
    if (env.previous.length > 1) {
      lines.push(
        "",
        "### Key points",
        ...env.previous.flatMap((result) => result.highlights.slice(0, 2)).map((point) => `- ${point}`),
      );
    }
    for (const result of env.previous) {
      lines.push("", `### ${result.title}`, ...result.highlights.map((point) => `- ${point}`));
    }
    lines.push(
      "",
      "### Recommended next steps",
      "- Confirm the findings above with the people who own the underlying data.",
      "- Choose one or two findings to act on first and agree how success will be measured.",
      "- Re-run this task when new data is available to see whether the picture has changed.",
    );
  } else {
    lines.push(
      `This is a structural draft for the request “${env.task}”. No other agent supplied findings, and mock mode cannot write original prose, so the sections below describe what each part should contain.`,
      "",
      "### Proposed structure",
      "- **Context:** why the topic matters to the reader and what question the document answers.",
      "- **Main points:** three to five points, each with one supporting fact or example.",
      "- **Implications:** what changes for the reader as a result.",
      "",
      "### Recommended next steps",
      "- Add a research or data task so the draft has findings to work from.",
      "- Connect an AI provider to generate full prose.",
    );
  }

  const findings = env.previous
    .map((result) => `## ${result.title} (from the ${AGENT_BY_ID[result.agentId].name})\n${result.output.slice(0, FINDINGS_LIMIT)}`)
    .join("\n\n");

  const FORMAT = "Format: Markdown using only '### ' headings and '- ' bullet points. No tables, no '#' or '##' headings, no title line. At most 350 words.";

  // A follow-up such as "make it shorter": the source material is the conversation, not new findings.
  const followUp = env.previous.length === 0 && env.history.length > 0;

  const result = await env.llm.complete({
    system: followUp
      ? `You are a professional writer continuing a conversation. Carry out the user's latest request, using the earlier answers in the conversation as your source material. Keep every fact and number exactly as it appears there and do not invent new ones. Give only the requested text, with no remarks about what you did. ${FORMAT}`
      : `You are a professional writer. Write a clear, well-organised document that answers the task. Base every factual claim and every number on the findings supplied; do not invent figures. Write in plain, direct prose. ${FORMAT}`,
    prompt: [
      `Task: ${env.task}`,
      `Your assignment: ${env.instruction}`,
      followUp
        ? "Choose headings that suit the request, or none for a short text."
        : `Section headings to use, in order: ${outline.sections.join(" / ")}`,
      "",
      findings ? `Findings from other agents:\n${findings}` : followUp ? "" : "No findings were supplied by other agents.",
      env.history.length ? `\nConversation so far (oldest first):\n${formatHistory(env.history)}` : "",
    ].join("\n"),
    mockResponse: lines.join("\n"),
    maxTokens: 2000,
  });

  const data: Draft = {
    text: result.simulated ? result.text : tidyModelMarkdown(result.text),
    origin: result.simulated ? "simulated" : "ai",
    model: result.simulated ? undefined : result.model,
  };

  let summary: string;
  if (!result.simulated) summary = `${result.model} drafted “${outline.title}”`;
  else if (result.fallbackReason) summary = `Model call failed (${result.fallbackReason}); used the template instead`;
  else summary = `Drafted “${outline.title}” from a template (no model call)`;

  return { summary, data };
};
