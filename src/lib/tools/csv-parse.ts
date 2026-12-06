// CSV parsing with no server-only dependencies, so the browser can use it too
// (to count rows and columns of a file before it is sent).

export type Row = Record<string, string>;

/** Picks the separator used in the header line: comma, semicolon or tab. */
export function detectDelimiter(text: string): string {
  const firstLine = text.slice(0, text.search(/\r|\n/) === -1 ? undefined : text.search(/\r|\n/));
  const counts = [",", ";", "\t"].map((delimiter) => ({ delimiter, count: firstLine.split(delimiter).length - 1 }));
  counts.sort((a, b) => b.count - a.count);
  return counts[0].count > 0 ? counts[0].delimiter : ",";
}

/**
 * Small CSV parser: handles quoted fields, escaped quotes, CRLF line endings,
 * a UTF-8 byte-order mark, and comma, semicolon or tab separators.
 */
export function parseCsv(input: string): Row[] {
  const text = input.replace(/^﻿/, "");
  const delimiter = detectDelimiter(text);
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === delimiter) {
      record.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      record.push(field);
      field = "";
      if (record.some((value) => value !== "")) records.push(record);
      record = [];
    } else {
      field += char;
    }
  }
  record.push(field);
  if (record.some((value) => value !== "")) records.push(record);

  const [header, ...body] = records;
  if (!header) return [];

  // Blank or repeated column names would overwrite each other, so make every name unique.
  const seen = new Map<string, number>();
  const names = header.map((raw, index) => {
    const base = raw.trim() || `column_${index + 1}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}_${count}`;
  });

  return body.map((values) => Object.fromEntries(names.map((name, index) => [name, (values[index] ?? "").trim()])));
}

/**
 * Reads a number the way a spreadsheet user writes it: "1,234.50", "₹ 4,500", "12%", "(300)".
 * Returns NaN for blanks and for anything that is not a number.
 */
export function toNumber(value: string): number {
  let text = value.trim();
  if (!text) return NaN;
  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  text = text.replace(/[₹$€£¥\s]/g, "").replace(/%$/, "").replace(/,(?=\d{2,3}(\D|$))/g, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(text)) return NaN;
  const number = Number(text);
  return negative ? -number : number;
}
