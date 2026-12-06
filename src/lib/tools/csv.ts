import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

export type Row = Record<string, string>;

/** Small CSV parser: handles quoted fields, escaped quotes and CRLF line endings. */
export function parseCsv(text: string): Row[] {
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
    } else if (char === ",") {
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
  return body.map((values) =>
    Object.fromEntries(header.map((name, index) => [name.trim(), (values[index] ?? "").trim()])),
  );
}

const DATASET_FILES = {
  sales: "sales.csv",
  campaigns: "campaigns.csv",
} as const;

export type DatasetName = keyof typeof DATASET_FILES;

/** Only the bundled sample files can be read; the name is never used as a free path. */
export async function loadDataset(name: DatasetName): Promise<{ file: string; rows: Row[] }> {
  const file = DATASET_FILES[name];
  const text = await readFile(path.join(process.cwd(), "src", "data", file), "utf8");
  return { file, rows: parseCsv(text) };
}
