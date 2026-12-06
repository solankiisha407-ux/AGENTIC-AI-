import "server-only";
import type { DatasetData } from "@/lib/tools/data";
import type { CampaignMetrics, CampaignRanking } from "@/lib/tools/marketing";
import { fmt } from "@/lib/tools/stats";
import type { AgentRunner } from "./types";

export const runMarketingAgent: AgentRunner = async (ctx) => {
  const dataset = await ctx.callTool<DatasetData>("load_campaigns");
  const metrics = await ctx.callTool<CampaignMetrics[]>("campaign_metrics", { rows: dataset.rows });
  const ranking = await ctx.callTool<CampaignRanking>("rank_campaigns", { metrics });

  const best = ranking.ranked[0];
  const worst = ranking.ranked[ranking.ranked.length - 1];
  const bestConverter = [...ranking.ranked].sort((a, b) => b.conversionRate - a.conversionRate)[0];
  const { totals } = ranking;

  const output = [
    `Dataset: \`${dataset.file}\`, ${dataset.rows.length} fictional campaigns. Combined spend ${fmt.money(totals.spend)} returned ${fmt.money(totals.revenue)} in revenue (ROAS ${fmt.times(totals.roas)}) with an overall conversion rate of ${fmt.pct(totals.conversionRate)}.`,
    "",
    "### Campaign performance, ranked by return on ad spend",
    "| Campaign | Channel | Spend | CTR | Conversion rate | CPA | ROAS |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...ranking.ranked.map(
      (m) =>
        `| ${m.campaign} | ${m.channel} | ${fmt.money(m.spend)} | ${fmt.pct(m.ctr)} | ${fmt.pct(m.conversionRate)} | ${fmt.money2(m.cpa)} | ${fmt.times(m.roas)} |`,
    ),
    "",
    "### What stands out",
    `- **Best return:** ${best.campaign} (${best.channel}) at ${fmt.times(best.roas)} ROAS and ${fmt.money2(best.cpa)} per conversion.`,
    `- **Best conversion rate:** ${bestConverter.campaign} converts ${fmt.pct(bestConverter.conversionRate)} of clicks.`,
    `- **Weakest return:** ${worst.campaign} (${worst.channel}) at ${fmt.times(worst.roas)} ROAS.`,
    "",
    "### Needs attention",
    ...(ranking.flags.length
      ? ranking.flags.map((flag) => `- **${flag.campaign}** ${flag.issue}.`)
      : ["- No campaign was flagged by the rules."]),
    "",
    "> Definitions: CTR = clicks ÷ impressions. Conversion rate = conversions ÷ clicks. CPA = spend ÷ conversions. ROAS = revenue ÷ spend.",
  ].join("\n");

  return {
    title: "Marketing campaign performance",
    output,
    highlights: [
      `Campaigns returned ${fmt.times(totals.roas)} on ${fmt.money(totals.spend)} of spend, converting ${fmt.pct(totals.conversionRate)} of clicks overall.`,
      `${best.campaign} (${best.channel}) has the best return at ${fmt.times(best.roas)} ROAS; ${worst.campaign} (${worst.channel}) has the weakest at ${fmt.times(worst.roas)}.`,
      ...(ranking.flags.length
        ? [`${ranking.flags.length} campaign${ranking.flags.length === 1 ? "" : "s"} flagged for attention: ${ranking.flags.map((f) => f.campaign).join(", ")}.`]
        : []),
    ],
    origin: "computed",
  };
};
