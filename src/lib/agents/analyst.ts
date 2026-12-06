import "server-only";
import type { DatasetData, TrendData } from "@/lib/tools/data";
import { isIdentifier, type ColumnProfile, type Patterns } from "@/lib/tools/explore";
import { fmt, type ColumnStats } from "@/lib/tools/stats";
import type { AgentContext, AgentOutput, AgentRunner } from "./types";

/** Makes a value from the user's file safe to place in a Markdown table cell. */
const cell = (value: string, max = 36) => {
  const clean = value.replace(/\|/g, "/").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean || "–";
};

const TYPE_LABEL = { number: "Number", date: "Date", text: "Text" } as const;

/** The built-in sales sample: the columns are known, so the analysis is specific. */
async function analyseSample(ctx: AgentContext): Promise<AgentOutput> {
  const dataset = await ctx.callTool<DatasetData>("load_dataset", { source: "sample" });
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
}

/** A file the user attached: nothing is known in advance, so profile it and look for patterns. */
async function analyseUpload(ctx: AgentContext): Promise<AgentOutput> {
  const dataset = await ctx.callTool<DatasetData>("load_dataset", { source: "upload" });
  const profiles = await ctx.callTool<ColumnProfile[]>("profile_columns", { rows: dataset.rows });
  const allStats = await ctx.callTool<ColumnStats[]>("compute_statistics", { rows: dataset.rows });
  const patterns = await ctx.callTool<Patterns>("find_patterns", { rows: dataset.rows, profiles });
  // Totals and averages of ids, codes or years mean nothing, so leave those columns out of the summary.
  const stats = allStats.filter((entry) => !isIdentifier(entry.column));

  const upload = ctx.upload;
  const truncated = upload && upload.totalRows > dataset.rows.length;
  const name = cell(dataset.file, 60);
  const missing = profiles.reduce((sum, profile) => sum + profile.missing, 0);

  const lines: string[] = [
    `File: \`${name}\`, ${fmt.int(dataset.rows.length)} rows and ${dataset.columns.length} columns${
      truncated ? ` (the first ${fmt.int(dataset.rows.length)} of ${fmt.int(upload.totalRows)} rows were analysed)` : ""
    }.`,
    "",
    "### Columns",
    "| Column | Type | Filled | Distinct | Examples |",
    "| --- | --- | --- | --- | --- |",
    ...profiles
      .slice(0, 30)
      .map(
        (p) =>
          `| ${cell(p.name)} | ${TYPE_LABEL[p.type]} | ${fmt.pct(p.filled / Math.max(dataset.rows.length, 1))} | ${fmt.int(p.distinct)} | ${cell(p.examples.join(", "), 44)} |`,
      ),
  ];

  if (stats.length) {
    lines.push(
      "",
      "### Numeric summary",
      "| Column | Total | Mean | Median | Min | Max | Std dev |",
      "| --- | --- | --- | --- | --- | --- | --- |",
      ...stats
        .slice(0, 12)
        .map(
          (s) =>
            `| ${cell(s.column)} | ${fmt.num(s.sum)} | ${fmt.num(s.mean)} | ${fmt.num(s.median)} | ${fmt.num(s.min)} | ${fmt.num(s.max)} | ${fmt.num(s.stdDev)} |`,
        ),
    );
  }

  const highlights: string[] = [
    `The file \`${name}\` has ${fmt.int(dataset.rows.length)} rows and ${dataset.columns.length} columns (${stats.length} numeric)${
      missing ? `, with ${fmt.int(missing)} empty cells` : " and no empty cells"
    }.`,
  ];

  const { breakdowns, trend, correlation } = patterns;

  for (const breakdown of breakdowns) {
    const top = breakdown.groups[0];
    lines.push(
      "",
      `### ${cell(breakdown.measure)} by ${cell(breakdown.column)}`,
      `| ${cell(breakdown.column)} | Total | Share | Rows | Average |`,
      "| --- | --- | --- | --- | --- |",
      ...breakdown.groups.map(
        (g) => `| ${cell(g.name)} | ${fmt.num(g.total)} | ${fmt.pct(g.share)} | ${fmt.int(g.count)} | ${fmt.num(g.mean)} |`,
      ),
    );
    if (breakdown.groupCount > breakdown.groups.length) {
      lines.push("", `Showing the top ${breakdown.groups.length} of ${breakdown.groupCount} values.`);
    }
    if (highlights.length < 3) {
      highlights.push(
        `${cell(top.name)} has the highest ${cell(breakdown.measure)} among ${breakdown.groupCount} ${cell(breakdown.column)} values: ${fmt.num(top.total)} (${fmt.pct(top.share)} of the total).`,
      );
    }
  }

  if (trend) {
    const first = trend.points[0];
    const last = trend.points[trend.points.length - 1];
    lines.push(
      "",
      `### ${cell(trend.measure)} over time`,
      `- From ${first.period} to ${last.period}, monthly ${cell(trend.measure)} moved from ${fmt.num(first.total)} to ${fmt.num(last.total)} (${fmt.signedPct(trend.changeRatio)}).`,
      Math.abs(trend.changeRatio) < 0.005 && Math.abs(trend.slope) < 1e-9
        ? "- The monthly figure was flat across the period."
        : `- A straight-line fit gives ${trend.slope >= 0 ? "an upward" : "a downward"} trend of ${fmt.num(Math.abs(trend.slope))} per month.`,
      `- Highest month: ${trend.best.period} (${fmt.num(trend.best.total)}). Lowest month: ${trend.worst.period} (${fmt.num(trend.worst.total)}).`,
      ...(trend.note ? [`- ${trend.note}`] : []),
      "",
      "| Month | Total |",
      "| --- | --- |",
      ...trend.points.slice(-24).map((point) => `| ${point.period} | ${fmt.num(point.total)} |`),
    );
    highlights.push(
      `Monthly ${cell(trend.measure)} changed ${fmt.signedPct(trend.changeRatio)} between ${first.period} and ${last.period}; the highest month was ${trend.best.period}.`,
    );
  }

  if (correlation) {
    const strength = Math.abs(correlation.r) >= 0.8 ? "strongly" : "moderately";
    const sentence = `${cell(correlation.a)} and ${cell(correlation.b)} move ${strength} ${correlation.r > 0 ? "together" : "in opposite directions"} (correlation ${correlation.r.toFixed(2)}).`;
    lines.push("", "### Relationships", `- ${sentence} A correlation shows a link, not that one causes the other.`);
    if (highlights.length < 3) highlights.push(sentence);
  }

  if (breakdowns.length === 0 && !trend && !correlation) {
    lines.push(
      "",
      "### Patterns",
      "- No category, time or correlation pattern stood out. The file may have no numeric measure, or too few rows.",
    );
  }

  lines.push(
    "",
    "> This is an automatic profile of the attached file. Column types were inferred from the values, so check any figure that matters before relying on it.",
  );

  return { title: `Analysis of ${name}`, output: lines.join("\n"), highlights, origin: "computed" };
}

export const runAnalystAgent: AgentRunner = (ctx) => (ctx.upload ? analyseUpload(ctx) : analyseSample(ctx));
