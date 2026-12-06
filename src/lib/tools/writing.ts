import "server-only";
import { AGENT_BY_ID } from "@/lib/agents/catalog";
import type { ToolImpl } from "./types";

export interface Outline {
  title: string;
  sections: string[];
}

export interface Draft {
  text: string;
  simulated: boolean;
}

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
      "- Connect an AI provider in a later version to generate full prose.",
    );
  }

  const result = await env.llm.complete({
    system: "You are a professional writer. Write a clear, structured document that follows the outline exactly.",
    prompt: `Task: ${env.task}\nOutline: ${outline.sections.join(" / ")}\nFindings:\n${env.previous
      .map((r) => `${r.title}:\n${r.highlights.join("\n")}`)
      .join("\n\n")}`,
    mockResponse: lines.join("\n"),
  });

  const data: Draft = { text: result.text, simulated: result.simulated };
  return {
    summary: `Drafted “${outline.title}”${result.simulated ? " from a template (no model call)" : ""}`,
    data,
  };
};
