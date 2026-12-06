import "server-only";
import notes from "@/data/knowledge.json";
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
  simulated: boolean;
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

export const summariseFindings: ToolImpl = async (input, env) => {
  const matches = (Array.isArray(input.notes) ? input.notes : []) as Note[];

  const mockResponse = matches
    .map((note) => [`### ${note.title}`, note.summary, "", ...note.keyPoints.map((point) => `- ${point}`)].join("\n"))
    .join("\n\n");

  const result = await env.llm.complete({
    system: "You are a research assistant. Condense the supplied notes into a clear briefing. Use only the notes.",
    prompt: `Task: ${env.task}\n\nNotes:\n${JSON.stringify(matches, null, 2)}`,
    mockResponse,
  });

  const data: Briefing = { text: result.text, simulated: result.simulated };
  return {
    summary: `Condensed ${matches.length} notes into a briefing${result.simulated ? " (template, no model call)" : ""}`,
    data,
  };
};
