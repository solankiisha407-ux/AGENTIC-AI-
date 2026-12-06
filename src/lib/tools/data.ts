import "server-only";
import { loadDataset, type Row } from "./csv";
import { toNumber } from "./csv-parse";
import { describe, linearSlope, type ColumnStats } from "./stats";
import type { ToolImpl } from "./types";

export interface DatasetData {
  file: string;
  columns: string[];
  rows: Row[];
}

export interface TrendData {
  months: { month: string; revenue: number }[];
  slopePerMonth: number;
  changeRatio: number;
  best: { month: string; revenue: number };
  worst: { month: string; revenue: number };
  regions: { region: string; revenue: number; share: number; secondHalfGrowth: number }[];
}

const rowsOf = (input: Record<string, unknown>): Row[] => {
  if (!Array.isArray(input.rows)) throw new Error("This tool needs the rows returned by a load tool.");
  return input.rows as Row[];
};

export const loadSalesDataset: ToolImpl = async (input, env) => {
  // The attached file, when the agent asks for it.
  if (input.source === "upload") {
    if (!env.upload) throw new Error("No file is attached to this message.");
    const { name, columns, rows, totalRows } = env.upload;
    const data: DatasetData = { file: name, columns, rows };
    return {
      summary: `Loaded ${rows.length} rows and ${columns.length} columns from the attached file${
        totalRows > rows.length ? ` (first ${rows.length} of ${totalRows} rows)` : ""
      }`,
      data,
    };
  }

  const { file, rows } = await loadDataset("sales");
  const columns = Object.keys(rows[0] ?? {});
  const data: DatasetData = { file, columns, rows };
  return { summary: `Loaded ${rows.length} rows and ${columns.length} columns from ${file}`, data };
};

export const computeStatistics: ToolImpl = async (input) => {
  const rows = rowsOf(input);
  const columns = Object.keys(rows[0] ?? {});
  const stats: ColumnStats[] = [];
  for (const column of columns) {
    // A column counts as numeric when at least 80% of its filled cells are numbers.
    const filled = rows.map((row) => row[column] ?? "").filter((value) => value !== "");
    const values = filled.map(toNumber).filter((value) => Number.isFinite(value));
    if (filled.length > 0 && values.length / filled.length >= 0.8) stats.push(describe(column, values));
  }
  return {
    summary: `Calculated statistics for ${stats.length} numeric columns (${stats.map((s) => s.column).join(", ")})`,
    data: stats,
  };
};

export const detectTrend: ToolImpl = async (input) => {
  const rows = rowsOf(input);
  const byMonth = new Map<string, number>();
  const byRegion = new Map<string, { total: number; firstHalf: number; secondHalf: number }>();

  const monthNames = [...new Set(rows.map((row) => row.month))].sort();
  const midpoint = monthNames[Math.floor(monthNames.length / 2)];

  for (const row of rows) {
    const revenue = Number(row.revenue);
    byMonth.set(row.month, (byMonth.get(row.month) ?? 0) + revenue);
    const region = byRegion.get(row.region) ?? { total: 0, firstHalf: 0, secondHalf: 0 };
    region.total += revenue;
    if (row.month < midpoint) region.firstHalf += revenue;
    else region.secondHalf += revenue;
    byRegion.set(row.region, region);
  }

  const months = monthNames.map((month) => ({ month, revenue: byMonth.get(month) ?? 0 }));
  if (months.length < 2) throw new Error("At least two months of data are needed to measure a trend.");

  const grandTotal = months.reduce((total, entry) => total + entry.revenue, 0);
  const first = months[0];
  const last = months[months.length - 1];
  const ordered = [...months].sort((a, b) => b.revenue - a.revenue);

  const data: TrendData = {
    months,
    slopePerMonth: linearSlope(months.map((entry) => entry.revenue)),
    changeRatio: (last.revenue - first.revenue) / first.revenue,
    best: ordered[0],
    worst: ordered[ordered.length - 1],
    regions: [...byRegion.entries()]
      .map(([region, value]) => ({
        region,
        revenue: value.total,
        share: value.total / grandTotal,
        secondHalfGrowth: (value.secondHalf - value.firstHalf) / value.firstHalf,
      }))
      .sort((a, b) => b.revenue - a.revenue),
  };

  return {
    summary: `Measured the revenue trend across ${months.length} months and ${data.regions.length} regions`,
    data,
  };
};
