// Short lines the characters say, shared by the chat (written) and the voice (spoken).
import type { AgentId } from "@/lib/orchestrator/types";
import { AGENT_BY_ID } from "./catalog";

/** "Sage", "Sage and Digit", "Sage, Digit and Pitch". */
export function nameList(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** What NEWUS says when it hands the work to the team. */
export function handoffLine(steps: { agentId: AgentId }[]): string {
  const workers = steps.filter((step) => step.agentId !== "report").map((step) => AGENT_BY_ID[step.agentId].persona.name);
  const hasReport = steps.some((step) => step.agentId === "report");
  const atlas = AGENT_BY_ID.report.persona.name;

  if (workers.length === 0) return `${atlas}, this one is yours.`;
  if (workers.length === 1 && !hasReport) return `${workers[0]}, this one is yours.`;
  return `I'll bring in ${nameList(workers)} for this${hasReport ? `, and ${atlas} will put it all together` : ""}.`;
}

/** What NEWUS says when it presents the result. */
export function wrapUpLine(steps: { agentId: AgentId }[]): string {
  return steps.length === 1 ? `Here's what ${AGENT_BY_ID[steps[0].agentId].persona.name} came back with.` : "Here's everything put together.";
}
