import "server-only";
import notes from "@/data/knowledge.json";
import { tidyModelMarkdown } from "@/lib/llm/format";
import type { Origin } from "@/lib/llm/types";
import { formatHistory } from "@/lib/orchestrator/types";
import type { ToolImpl } from "./types";

export interface Note {
  id: string;
  title: string;
  tags: string[];
  summary: string;
  keyPoints: string[];
}

export interface Briefing {
  text: string;
  origin: Origin;
  /** The model that wrote the briefing, when one did. */
  model?: string;
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "into", "about", "what", "how", "why", "are", "was",
  "write", "create", "make", "give", "short", "summary", "summarise", "summarize", "report", "research",
  "explain", "works", "work", "key", "ideas", "full", "please", "their", "have", "which",
]);

export const searchNotes: ToolImpl = async (input) => {
  const query = String(input.query ?? "").toLowerCase();
  const words = new Set((query.match(/[a-z][a-z-]+/g) ?? []).filter((word) => word.length > 2 && !STOP_WORDS.has(word)));

  const scored = (notes as Note[])
    .map((note) => {
      const titleWords = note.title.toLowerCase().split(/\W+/);
      let score = 0;
      for (const word of words) {
        if (note.tags.includes(word)) score += 2;
        if (titleWords.includes(word)) score += 1;
      }
      return { note, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const matches = scored.map((entry) => entry.note);
  return {
    summary: matches.length
      ? `Matched ${matches.length} of ${notes.length} notes: ${matches.map((note) => note.title).join(", ")}`
      : `No match among ${notes.length} offline notes`,
    data: matches,
  };
};

const FORMAT_RULES =
  "Format: Markdown using only '### ' headings and '- ' bullet points. No tables, no '#' or '##' headings. At most 250 words.";

export const summariseFindings: ToolImpl = async (input, env) => {
  const matches = (Array.isArray(input.notes) ? input.notes : []) as Note[];

  // Template used in mock mode, and as the fallback if the model call fails.
  const mockResponse = matches
    .map((note) => [`### ${note.title}`, note.summary, "", ...note.keyPoints.map((point) => `- ${point}`)].join("\n"))
    .join("\n\n");

  // Earlier exchanges, so that a follow-up such as "explain the second point" makes sense.
  const conversation = env.history.length
    ? `\n\nConversation so far (oldest first), for context:\n${formatHistory(env.history)}`
    : "";

  const result = matches.length
    ? await env.llm.complete({
        system: `You are a research assistant. Write a briefing that directly answers the task. Use the supplied notes where they are relevant, and add well-established general knowledge where the notes do not cover the question. Do not invent statistics, dates, quotes or citations, and say so plainly when something is uncertain. ${FORMAT_RULES}`,
        prompt: `Task: ${env.task}\nYour assignment: ${env.instruction}\n\nNotes:\n${JSON.stringify(matches, null, 2)}${conversation}`,
        mockResponse,
      })
    : await env.llm.complete({
        system: `You are a research assistant. No source notes are available, so write a briefing from your general knowledge. Be accurate and cautious: do not invent statistics, dates, quotes or citations, and say so plainly when something is uncertain or may be out of date. ${FORMAT_RULES}`,
        prompt: `Task: ${env.task}\nYour assignment: ${env.instruction}${conversation}`,
        mockResponse,
      });

  const data: Briefing = {
    text: result.simulated ? result.text : tidyModelMarkdown(result.text),
    origin: result.simulated ? "simulated" : "ai",
    model: result.simulated ? undefined : result.model,
  };

  let summary: string;
  if (!result.simulated) {
    summary = matches.length
      ? `${result.model} wrote a briefing using ${matches.length} matched ${matches.length === 1 ? "note" : "notes"} and its general knowledge`
      : `${result.model} wrote a briefing from general knowledge (no notes matched)`;
  } else if (result.fallbackReason) {
    summary = `Model call failed (${result.fallbackReason}); used the template instead`;
  } else {
    summary = `Condensed ${matches.length} notes into a briefing (template, no model call)`;
  }
  return { summary, data };
};
