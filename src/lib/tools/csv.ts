import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseCsv, type Row } from "./csv-parse";

export { parseCsv, type Row };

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
