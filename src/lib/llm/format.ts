// Helpers for text that comes back from an AI model.

/**
 * Agent output is nested inside a larger report, so it may only use ### headings
 * and "-" bullets. Models do not always follow that, so tidy the text here.
 */
export function tidyModelMarkdown(text: string): string {
  return text
    // The model sometimes copies the "NEWUS:" label it sees in the conversation history.
    .replace(/^\s*(\*\*)?NEWUS:?(\*\*)?:?\s+/i, "")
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

  const prose = text.replace(/^###.*$/gm, " ").replace(/^(-|\d+\.)\s+/gm, "").replace(/\s+/g, " ");
  const sentences = clean(prose).match(/[^.!?]+[.!?]/g) ?? [];
  return sentences.slice(0, limit).map((sentence) => sentence.trim());
}

/** Finds and parses the first JSON object in a model reply. Returns null if there is none. */
export function parseJsonObject(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  const candidate = text.slice(start, end + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    // Models often put real line breaks inside JSON strings, which strict JSON forbids.
    try {
      return JSON.parse(escapeControlCharsInStrings(candidate));
    } catch {
      return null;
    }
  }
}

/** Escapes raw line breaks and tabs that appear inside JSON string values. */
function escapeControlCharsInStrings(json: string): string {
  let out = "";
  let inString = false;
  for (let i = 0; i < json.length; i++) {
    const char = json[i];
    if (inString && char === "\\") {
      out += char + (json[i + 1] ?? "");
      i++;
    } else if (char === '"') {
      inString = !inString;
      out += char;
    } else if (inString && char === "\n") {
      out += "\\n";
    } else if (inString && char === "\r") {
      // Dropped: the following \n carries the line break.
    } else if (inString && char === "\t") {
      out += "\\t";
    } else {
      out += char;
    }
  }
  return out;
}
