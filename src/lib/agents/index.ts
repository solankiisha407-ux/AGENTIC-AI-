import "server-only";
import type { AgentId } from "@/lib/orchestrator/types";
import { runAnalystAgent } from "./analyst";
import { runMarketingAgent } from "./marketing";
import { runReportAgent } from "./report";
import { runResearchAgent } from "./research";
import type { AgentRunner } from "./types";
import { runWriterAgent } from "./writer";

export const AGENT_RUNNERS: Record<AgentId, AgentRunner> = {
  research: runResearchAgent,
  analyst: runAnalystAgent,
  marketing: runMarketingAgent,
  writer: runWriterAgent,
  report: runReportAgent,
};
