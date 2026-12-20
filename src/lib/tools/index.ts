import "server-only";
import { computeStatistics, detectTrend, loadSalesDataset } from "./data";
import { findPatterns, profileColumns } from "./explore";
import { campaignMetrics, loadCampaigns, rankCampaigns } from "./marketing";
import { collectOutputs, compileReport } from "./report";
import { lookAtImage, searchNotes, summariseFindings } from "./research";
import type { ToolImpl } from "./types";
import { webSearch } from "./web";
import { buildOutline, draftDocument } from "./writing";

/**
 * Every tool the platform can run, by name. Which agent may call which tool is
 * decided by the catalog (src/lib/agents/catalog.ts) and enforced by the orchestrator.
 */
export const TOOLS: Record<string, ToolImpl> = {
  search_notes: searchNotes,
  web_search: webSearch,
  look_at_image: lookAtImage,
  summarise_findings: summariseFindings,
  load_dataset: loadSalesDataset,
  compute_statistics: computeStatistics,
  detect_trend: detectTrend,
  profile_columns: profileColumns,
  find_patterns: findPatterns,
  load_campaigns: loadCampaigns,
  campaign_metrics: campaignMetrics,
  rank_campaigns: rankCampaigns,
  build_outline: buildOutline,
  draft_document: draftDocument,
  collect_outputs: collectOutputs,
  compile_report: compileReport,
};
