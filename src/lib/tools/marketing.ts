import "server-only";
import { loadDataset, type Row } from "./csv";
import { describe } from "./stats";
import type { DatasetData } from "./data";
import type { ToolImpl } from "./types";

export interface CampaignMetrics {
  campaign: string;
  channel: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
  /** clicks ÷ impressions */
  ctr: number;
  /** conversions ÷ clicks */
  conversionRate: number;
  /** spend ÷ conversions */
  cpa: number;
  /** revenue ÷ spend */
  roas: number;
}

export interface CampaignRanking {
  ranked: CampaignMetrics[];
  totals: { spend: number; revenue: number; clicks: number; conversions: number; conversionRate: number; roas: number };
  flags: { campaign: string; issue: string }[];
}

export const loadCampaigns: ToolImpl = async () => {
  const { file, rows } = await loadDataset("campaigns");
  const columns = Object.keys(rows[0] ?? {});
  const data: DatasetData = { file, columns, rows };
  return { summary: `Loaded ${rows.length} campaigns from ${file}`, data };
};

export const campaignMetrics: ToolImpl = async (input) => {
  if (!Array.isArray(input.rows)) throw new Error("campaign_metrics needs the rows returned by load_campaigns.");
  const metrics: CampaignMetrics[] = (input.rows as Row[]).map((row) => {
    const spend = Number(row.spend);
    const impressions = Number(row.impressions);
    const clicks = Number(row.clicks);
    const conversions = Number(row.conversions);
    const revenue = Number(row.revenue);
    return {
      campaign: row.campaign,
      channel: row.channel,
      spend,
      impressions,
      clicks,
      conversions,
      revenue,
      ctr: impressions ? clicks / impressions : 0,
      conversionRate: clicks ? conversions / clicks : 0,
      cpa: conversions ? spend / conversions : 0,
      roas: spend ? revenue / spend : 0,
    };
  });
  return { summary: `Calculated CTR, conversion rate, CPA and ROAS for ${metrics.length} campaigns`, data: metrics };
};

export const rankCampaigns: ToolImpl = async (input) => {
  if (!Array.isArray(input.metrics)) throw new Error("rank_campaigns needs the output of campaign_metrics.");
  const metrics = input.metrics as CampaignMetrics[];
  const ranked = [...metrics].sort((a, b) => b.roas - a.roas);

  const sum = (pick: (m: CampaignMetrics) => number) => metrics.reduce((total, m) => total + pick(m), 0);
  const spend = sum((m) => m.spend);
  const revenue = sum((m) => m.revenue);
  const clicks = sum((m) => m.clicks);
  const conversions = sum((m) => m.conversions);

  const medianCtr = describe("ctr", metrics.map((m) => m.ctr)).median;
  const medianConversion = describe("cr", metrics.map((m) => m.conversionRate)).median;

  const flags: CampaignRanking["flags"] = [];
  for (const m of ranked) {
    if (m.roas < 1) {
      flags.push({ campaign: m.campaign, issue: "returns less revenue than it costs" });
    } else if (m.ctr > medianCtr && m.conversionRate < medianConversion) {
      flags.push({ campaign: m.campaign, issue: "earns clicks but converts below the median, which points to the landing page" });
    }
  }

  const data: CampaignRanking = {
    ranked,
    totals: {
      spend,
      revenue,
      clicks,
      conversions,
      conversionRate: clicks ? conversions / clicks : 0,
      roas: spend ? revenue / spend : 0,
    },
    flags,
  };
  return {
    summary: `Ranked ${ranked.length} campaigns by ROAS; top is ${ranked[0]?.campaign ?? "n/a"}, ${flags.length} flagged`,
    data,
  };
};
