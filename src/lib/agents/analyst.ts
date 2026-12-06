import "server-only";
import type { DatasetData, TrendData } from "@/lib/tools/data";
import { fmt, type ColumnStats } from "@/lib/tools/stats";
import type { AgentRunner } from "./types";

export const runAnalystAgent: AgentRunner = async (ctx) => {
  const dataset = await ctx.callTool<DatasetData>("load_dataset", { name: "sales" });
  const stats = await ctx.callTool<ColumnStats[]>("compute_statistics", { rows: dataset.rows });
  const trend = await ctx.callTool<TrendData>("detect_trend", { rows: dataset.rows });

  const first = trend.months[0];
  const last = trend.months[trend.months.length - 1];
  const direction = trend.slopePerMonth >= 0 ? "upward" : "downward";
  const topRegion = trend.regions[0];
  const fastestRegion = [...trend.regions].sort((a, b) => b.secondHalfGrowth - a.secondHalfGrowth)[0];
  const totalRevenue = trend.months.reduce((total, entry) => total + entry.revenue, 0);

  const output = [
    `Dataset: \`${dataset.file}\`, ${dataset.rows.length} rows and ${dataset.columns.length} columns of fictional sample data covering ${first.month} to ${last.month}.`,
    "",
    "### Descriptive statistics",
    "| Column | Total | Mean | Median | Min | Max | Std dev |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...stats.map(
      (s) =>
        `| ${s.column} | ${fmt.int(s.sum)} | ${fmt.num(s.mean)} | ${fmt.num(s.median)} | ${fmt.int(s.min)} | ${fmt.int(s.max)} | ${fmt.num(s.stdDev)} |`,
    ),
    "",
    "### Revenue trend",
    `- Monthly revenue moved from ${fmt.money(first.revenue)} in ${first.month} to ${fmt.money(last.revenue)} in ${last.month} (${fmt.signedPct(trend.changeRatio)}).`,
    `- A straight-line fit gives an ${direction} trend of ${fmt.money(Math.abs(trend.slopePerMonth))} per month.`,
    `- Strongest month: ${trend.best.month} (${fmt.money(trend.best.revenue)}). Weakest month: ${trend.worst.month} (${fmt.money(trend.worst.revenue)}).`,
    "",
    "### Revenue by region",
    "| Region | Revenue | Share | Second half vs first half |",
    "| --- | --- | --- | --- |",
    ...trend.regions.map(
      (r) => `| ${r.region} | ${fmt.money(r.revenue)} | ${fmt.pct(r.share)} | ${fmt.signedPct(r.secondHalfGrowth)} |`,
    ),
    "",
    "### Monthly revenue",
    "| Month | Revenue |",
    "| --- | --- |",
    ...trend.months.map((entry) => `| ${entry.month} | ${fmt.money(entry.revenue)} |`),
  ].join("\n");

  return {
    title: "Sales data analysis",
    output,
    highlights: [
      `Total revenue for the period was ${fmt.money(totalRevenue)}, with monthly revenue changing ${fmt.signedPct(trend.changeRatio)} from ${first.month} to ${last.month}.`,
      `${topRegion.region} is the largest region with ${fmt.pct(topRegion.share)} of revenue; ${fastestRegion.region} grew fastest in the second half (${fmt.signedPct(fastestRegion.secondHalfGrowth)}).`,
      `${trend.best.month} was the strongest month (${fmt.money(trend.best.revenue)}) and ${trend.worst.month} the weakest (${fmt.money(trend.worst.revenue)}).`,
    ],
    origin: "computed",
  };
};
