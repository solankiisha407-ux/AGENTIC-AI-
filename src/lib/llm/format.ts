// Helpers for text that comes back from an AI model.

/**
 * Agent output is nested inside a larger report, so it may only use ### headings
 * and "-" bullets. Models do not always follow that, so tidy the text here.
 */
export function tidyModelMarkdown(text: string): string {
  return text
    .replace(/^```[a-z]*\s*$/gim, "")
    .split("\n")
    .map((line) => {
      const trimmed = line.trimEnd();
      if (/^#{1,6}\s+/.test(trimmed)) return `### ${trimmed.replace(/^#{1,6}\s+/, "").replace(/\*\*/g, "")}`;
      if (/^\s*[*•]\s+/.test(trimmed)) return `- ${trimmed.replace(/^\s*[*•]\s+/, "")}`;
      if (/^\s+-\s+/.test(trimmed)) return `- ${trimmed.replace(/^\s+-\s+/, "")}`;
      return trimmed;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Pulls up to `limit` short findings out of model text for later agents to reuse. */
export function extractHighlights(text: string, limit = 3): string[] {
  const clean = (line: string) => line.replace(/\*\*/g, "").replace(/`/g, "").trim();
  const bullets = text
    .split("\n")
    .filter((line) => /^(-|\d+\.)\s+/.test(line))
    .map((line) => clean(line.replace(/^(-|\d+\.)\s+/, "")))
    .filter((line) => line.length > 20);
  if (bullets.length) return bullets.slice(0, limit);

  const sentences = clean(text.replace(/^###.*$/gm, " ").replace(/\s+/g, " ")).match(/[^.!?]+[.!?]/g) ?? [];
  return sentences.slice(0, limit).map((sentence) => sentence.trim());
}

/** Finds and parses the first JSON object in a model reply. Returns null if there is none. */
export function parseJsonObject(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}
