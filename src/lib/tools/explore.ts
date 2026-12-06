import "server-only";
import { toNumber, type Row } from "./csv-parse";
import { linearSlope } from "./stats";
import type { ToolImpl } from "./types";

/**
 * Tools for a file the user attached. Unlike the sample-data tools, these know
 * nothing about the columns in advance: they work out each column's type and
 * then look for the patterns that usually matter.
 */

export type ColumnType = "number" | "date" | "text";

export interface ColumnProfile {
  name: string;
  type: ColumnType;
  filled: number;
  missing: number;
  distinct: number;
  /** A few example values, or the most common ones for text columns. */
  examples: string[];
}

export interface Breakdown {
  column: string;
  measure: string;
  groupCount: number;
  groups: { name: string; total: number; share: number; count: number; mean: number }[];
}

export interface TimeTrend {
  column: string;
  measure: string;
  points: { period: string; total: number }[];
  changeRatio: number;
  slope: number;
  best: { period: string; total: number };
  worst: { period: string; total: number };
  /** Set when the date format had to be guessed. */
  note?: string;
}

export interface Patterns {
  measure: string | null;
  /** The measure split by up to two category columns. */
  breakdowns: Breakdown[];
  trend?: TimeTrend;
  correlation?: { a: string; b: string; r: number };
}

const rowsOf = (input: Record<string, unknown>): Row[] => {
  if (!Array.isArray(input.rows)) throw new Error("This tool needs the rows returned by load_dataset.");
  return input.rows as Row[];
};

const ISO_DATE = /^\d{4}-\d{1,2}(-\d{1,2})?([T ].*)?$/;
const SLASH_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/;

function looksLikeDate(value: string): boolean {
  if (ISO_DATE.test(value) || SLASH_DATE.test(value)) return true;
  return /[a-z]{3}/i.test(value) && /\d{2,4}/.test(value) && !Number.isNaN(Date.parse(value));
}

const share = (count: number, of: number) => (of === 0 ? 0 : count / of);

export function profileRows(rows: Row[]): ColumnProfile[] {
  const names = Object.keys(rows[0] ?? {});
  return names.map((name) => {
    const values = rows.map((row) => row[name] ?? "").filter((value) => value !== "");
    const counts = new Map<string, number>();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);

    const numeric = values.filter((value) => Number.isFinite(toNumber(value))).length;
    const dates = values.filter(looksLikeDate).length;

    let type: ColumnType = "text";
    if (values.length && share(dates, values.length) >= 0.8 && share(numeric, values.length) < 0.8) type = "date";
    else if (values.length && share(numeric, values.length) >= 0.8) type = "number";

    const examples =
      type === "text"
        ? [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([value]) => value)
        : values.slice(0, 3);

    return { name, type, filled: values.length, missing: rows.length - values.length, distinct: counts.size, examples };
  });
}

export const profileColumns: ToolImpl = async (input) => {
  const profiles = profileRows(rowsOf(input));
  const tally = (type: ColumnType) => profiles.filter((profile) => profile.type === type).length;
  return {
    summary: `Profiled ${profiles.length} columns: ${tally("number")} numeric, ${tally("date")} date, ${tally("text")} text`,
    data: profiles,
  };
};

/** Columns that are numbers but not measurements: ids, codes, years, phone numbers. */
const IDENTIFIER = /(^|[^a-z])(id|no|num|number|code|zip|pin|pincode|phone|mobile|year|sku)([^a-z]|$)/i;
/**
 * Which numeric column is the headline figure, best first: money that was earned,
 * then other money (a unit price is a poor thing to total), then quantities.
 */
const MEASURE_RANK = [
  /revenue|sales|amount|turnover|gmv|income|profit|total|value/i,
  /spend|cost|expense|salary|budget|price|rate|fee/i,
  /qty|quantity|units|orders|count|score|volume/i,
];

export const isIdentifier = (name: string) => IDENTIFIER.test(name);

function chooseMeasure(rows: Row[], profiles: ColumnProfile[]): string | null {
  const candidates = profiles.filter(
    (profile) => profile.type === "number" && !IDENTIFIER.test(profile.name) && profile.distinct > 1,
  );
  if (candidates.length === 0) return null;
  for (const pattern of MEASURE_RANK) {
    const hinted = candidates.find((profile) => pattern.test(profile.name));
    if (hinted) return hinted.name;
  }

  // Otherwise the column with the largest total is usually the headline figure.
  const total = (name: string) =>
    rows.reduce((sum, row) => {
      const value = toNumber(row[name] ?? "");
      return Number.isFinite(value) ? sum + Math.abs(value) : sum;
    }, 0);
  return candidates.map((profile) => ({ name: profile.name, total: total(profile.name) })).sort((a, b) => b.total - a.total)[0].name;
}

/** Turns a date value into a "YYYY-MM" period. `dayFirst` settles 03/04/2025-style dates. */
function toPeriod(value: string, dayFirst: boolean): string | null {
  if (ISO_DATE.test(value)) {
    const [year, month] = value.split(/[-T ]/);
    return `${year}-${month.padStart(2, "0")}`;
  }
  const slash = SLASH_DATE.exec(value);
  if (slash) {
    const [, first, second, rawYear] = slash;
    const year = rawYear.length === 2 ? `20${rawYear}` : rawYear;
    const month = dayFirst ? second : first;
    if (Number(month) < 1 || Number(month) > 12) return null;
    return `${year}-${month.padStart(2, "0")}`;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}`;
}

function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let top = 0;
  let squaresX = 0;
  let squaresY = 0;
  for (let i = 0; i < n; i++) {
    top += (xs[i] - meanX) * (ys[i] - meanY);
    squaresX += (xs[i] - meanX) ** 2;
    squaresY += (ys[i] - meanY) ** 2;
  }
  const bottom = Math.sqrt(squaresX * squaresY);
  return bottom === 0 ? 0 : top / bottom;
}

export const findPatterns: ToolImpl = async (input) => {
  const rows = rowsOf(input);
  const profiles = Array.isArray(input.profiles) ? (input.profiles as ColumnProfile[]) : profileRows(rows);
  const measure = chooseMeasure(rows, profiles);
  const patterns: Patterns = { measure, breakdowns: [] };
  const found: string[] = [];

  if (measure) {
    const amount = (row: Row) => toNumber(row[measure] ?? "");

    // 1. The measure split by category: text columns with a manageable number of values (up to two of them).
    const categories = profiles
      .filter((p) => p.type === "text" && p.distinct >= 2 && p.distinct <= 25 && p.distinct <= rows.length / 2)
      // Real categories (three or more values) come before yes/no flags; then fewest values first.
      .sort((a, b) => Number(a.distinct < 3) - Number(b.distinct < 3) || a.distinct - b.distinct)
      .slice(0, 2);
    for (const category of categories) {
      const groups = new Map<string, { total: number; count: number }>();
      for (const row of rows) {
        const value = amount(row);
        if (!Number.isFinite(value)) continue;
        const key = row[category.name] || "(blank)";
        const group = groups.get(key) ?? { total: 0, count: 0 };
        group.total += value;
        group.count++;
        groups.set(key, group);
      }
      const grand = [...groups.values()].reduce((sum, group) => sum + group.total, 0);
      patterns.breakdowns.push({
        column: category.name,
        measure,
        groupCount: groups.size,
        groups: [...groups.entries()]
          .map(([name, group]) => ({
            name,
            total: group.total,
            count: group.count,
            mean: group.total / group.count,
            share: grand === 0 ? 0 : group.total / grand,
          }))
          .sort((a, b) => b.total - a.total)
          .slice(0, 8),
      });
      found.push(`${measure} by ${category.name}`);
    }

    // 2. The measure over time, by month.
    const dateColumn = profiles.find((p) => p.type === "date");
    if (dateColumn) {
      const raw = rows.map((row) => row[dateColumn.name] ?? "");
      const slashParts = raw.map((value) => SLASH_DATE.exec(value)).filter((match): match is RegExpExecArray => match !== null);
      const firstOver12 = slashParts.some((match) => Number(match[1]) > 12);
      const secondOver12 = slashParts.some((match) => Number(match[2]) > 12);
      const ambiguous = slashParts.length > 0 && !firstOver12 && !secondOver12;
      const dayFirst = firstOver12 || !secondOver12;

      const byPeriod = new Map<string, number>();
      for (const row of rows) {
        const value = amount(row);
        const period = toPeriod(row[dateColumn.name] ?? "", dayFirst);
        if (!period || !Number.isFinite(value)) continue;
        byPeriod.set(period, (byPeriod.get(period) ?? 0) + value);
      }
      const points = [...byPeriod.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([period, total]) => ({ period, total }));
      if (points.length >= 2) {
        const ordered = [...points].sort((a, b) => b.total - a.total);
        const first = points[0];
        const last = points[points.length - 1];
        patterns.trend = {
          column: dateColumn.name,
          measure,
          points,
          changeRatio: first.total === 0 ? 0 : (last.total - first.total) / Math.abs(first.total),
          slope: linearSlope(points.map((point) => point.total)),
          best: ordered[0],
          worst: ordered[ordered.length - 1],
          note: ambiguous ? "Dates such as 03/04/2025 were read as day/month/year." : undefined,
        };
        found.push(`${measure} over ${points.length} months`);
      }
    }
  }

  // 3. The strongest relationship between two numeric columns.
  const numeric = profiles.filter((p) => p.type === "number" && !IDENTIFIER.test(p.name) && p.distinct > 2).slice(0, 8);
  let strongest: Patterns["correlation"];
  for (let i = 0; i < numeric.length; i++) {
    for (let j = i + 1; j < numeric.length; j++) {
      const xs: number[] = [];
      const ys: number[] = [];
      for (const row of rows) {
        const x = toNumber(row[numeric[i].name] ?? "");
        const y = toNumber(row[numeric[j].name] ?? "");
        if (Number.isFinite(x) && Number.isFinite(y)) {
          xs.push(x);
          ys.push(y);
        }
      }
      if (xs.length < 5) continue;
      const r = pearson(xs, ys);
      if (!strongest || Math.abs(r) > Math.abs(strongest.r)) strongest = { a: numeric[i].name, b: numeric[j].name, r };
    }
  }
  if (strongest && Math.abs(strongest.r) >= 0.5) {
    patterns.correlation = strongest;
    found.push(`a link between ${strongest.a} and ${strongest.b}`);
  }

  return {
    summary: found.length ? `Found ${found.join("; ")}` : "No clear category, time or correlation pattern was found",
    data: patterns,
  };
};
