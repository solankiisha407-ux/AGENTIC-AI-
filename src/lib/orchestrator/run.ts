import "server-only";
import { AGENT_RUNNERS } from "@/lib/agents";
import { AGENT_BY_ID } from "@/lib/agents/catalog";
import type { AgentContext } from "@/lib/agents/types";
import { getProvider } from "@/lib/llm";
import { TOOLS } from "@/lib/tools";
import { webSearchEnabled } from "@/lib/tools/web";
import type { AgentResult, ToolEnv, Upload } from "@/lib/tools/types";
import { createPlan, titleFromTask } from "./planner";
import type { PlanStep, RunEvent, RunRequest } from "./types";

type EventInput = RunEvent extends infer E ? (E extends RunEvent ? Omit<E, "at"> : never) : never;

const MAX_ATTEMPTS = 2;

/** Pauses make each step visible in the UI. They are the only artificial part of timing. */
const PACE = {
  normal: { plan: 800, tool: 550, handoff: 350 },
  fast: { plan: 150, tool: 100, handoff: 60 },
};

function summariseInput(input: Record<string, unknown>): string {
  const parts = Object.entries(input).map(([key, value]) => {
    if (Array.isArray(value)) return `${key}: [${value.length} items]`;
    if (typeof value === "object" && value !== null) return `${key}: {…}`;
    return `${key}: ${JSON.stringify(value)}`;
  });
  const text = parts.join(", ");
  if (!text) return "no input";
  return text.length > 140 ? `${text.slice(0, 137)}…` : text;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * The orchestrator: plan the task, delegate each step to an agent, collect the
 * results, recover from failures where possible and combine everything at the end.
 * Every decision and action is reported through `emit`.
 */
export async function runOrchestration(
  request: RunRequest,
  emit: (event: RunEvent) => void,
  signal?: AbortSignal,
  /** The attached file, already parsed and size-checked by the API route. */
  upload?: Upload,
  /** A picture sent with this message, already checked by the API route. */
  image?: string,
): Promise<void> {
  const startedAt = Date.now();
  const send = (event: EventInput) => emit({ ...event, at: Date.now() } as RunEvent);

  const pace = PACE[request.pace === "fast" ? "fast" : "normal"];
  const pause = async (ms: number) => {
    await new Promise((resolve) => setTimeout(resolve, ms));
    if (signal?.aborted) throw new Error("Run cancelled.");
  };

  const llm = await getProvider();
  const task = request.task.trim();

  send({ type: "run_started", runId: crypto.randomUUID(), task, mode: llm.live ? "live" : "mock", provider: llm.model ? `${llm.label} · ${llm.model}` : llm.label });

  // 1. Understand the task and decide who is needed. (A live model call takes its own time.)
  if (!llm.live || request.agents?.length) await pause(pace.plan);
  const history = request.history ?? [];
  const plan = await createPlan(task, llm, request.agents, history, upload ? { name: upload.name, columns: upload.columns } : undefined, webSearchEnabled(), Boolean(image));
  send({ type: "plan_created", plan });

  // The AI planner's objective reads better as a heading than a raw follow-up such as "make it shorter".
  const title = llm.live && plan.objective ? titleFromTask(plan.objective) : titleFromTask(task);

  // Conversation: the orchestrator has already answered, so no agent is called.
  if (plan.directReply) {
    send({
      type: "run_completed",
      status: "completed",
      output: plan.directReply,
      origin: plan.directOrigin,
      durationMs: Date.now() - startedAt,
    });
    return;
  }

  const results: AgentResult[] = [];
  const failed: PlanStep[] = [];
  let injectFailure = Boolean(request.simulateFailure);

  // 2. Delegate each step in order. Later agents receive earlier results.
  for (const step of plan.steps) {
    const info = AGENT_BY_ID[step.agentId];
    const allowedTools = new Set(info.tools.map((tool) => tool.name));
    const env: ToolEnv = { task, instruction: step.instruction, previous: results, history, upload, image, llm };

    const ctx: AgentContext = {
      task,
      title,
      instruction: step.instruction,
      search: step.search,
      previous: results,
      live: llm.live,
      hasImage: Boolean(image),
      upload: upload ? { name: upload.name, totalRows: upload.totalRows } : undefined,
      async callTool<T>(name: string, input: Record<string, unknown> = {}): Promise<T> {
        const tool = TOOLS[name];
        if (!tool || !allowedTools.has(name)) {
          throw new Error(`${info.name} is not permitted to call "${name}".`);
        }
        send({ type: "tool_called", stepId: step.id, agentId: step.agentId, tool: name, input: summariseInput(input) });
        const toolStarted = Date.now();
        try {
          await pause(pace.tool);
          if (injectFailure) {
            injectFailure = false;
            throw new Error(`${name} timed out (failure injected from Settings for demonstration).`);
          }
          const output = await tool(input, env);
          send({
            type: "tool_result",
            stepId: step.id,
            agentId: step.agentId,
            tool: name,
            ok: true,
            summary: output.summary,
            durationMs: Date.now() - toolStarted,
          });
          return output.data as T;
        } catch (error) {
          if (signal?.aborted) throw error;
          send({
            type: "tool_result",
            stepId: step.id,
            agentId: step.agentId,
            tool: name,
            ok: false,
            summary: messageOf(error),
            durationMs: Date.now() - toolStarted,
          });
          throw error;
        }
      },
    };

    // 3. Run the agent, retrying once before giving up on this step.
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const agentStarted = Date.now();
      send({ type: "agent_started", stepId: step.id, agentId: step.agentId, instruction: step.instruction, attempt });
      try {
        const output = await AGENT_RUNNERS[step.agentId](ctx);
        results.push({ ...output, agentId: step.agentId });
        send({
          type: "agent_completed",
          stepId: step.id,
          agentId: step.agentId,
          output: output.output,
          highlights: output.highlights,
          origin: output.origin,
          simulated: output.origin === "simulated",
          durationMs: Date.now() - agentStarted,
        });
        break;
      } catch (error) {
        if (signal?.aborted) throw error;
        if (attempt < MAX_ATTEMPTS) {
          send({ type: "agent_retry", stepId: step.id, agentId: step.agentId, error: messageOf(error), nextAttempt: attempt + 1 });
        } else {
          failed.push(step);
          send({ type: "agent_failed", stepId: step.id, agentId: step.agentId, error: messageOf(error) });
        }
      }
    }
    await pause(pace.handoff);
  }

  // 4. Combine the results into one response.
  if (results.length === 0) {
    send({ type: "run_failed", error: "No agent was able to complete its step." });
    return;
  }

  const report = results.find((result) => result.agentId === "report");
  let output: string;
  if (report) {
    output = report.output;
  } else if (results.length === 1) {
    output = `# ${title}\n\n${results[0].output}`;
  } else {
    output = [`# ${title}`, ...results.map((result) => `## ${result.title}\n\n${result.output}`)].join("\n\n");
  }

  if (failed.length) {
    const names = failed.map((step) => AGENT_BY_ID[step.agentId].name).join(", ");
    output += `\n\n> Partial result: ${names} could not complete and ${failed.length === 1 ? "is" : "are"} missing from this response.`;
  }

  send({
    type: "run_completed",
    status: failed.length ? "partial" : "completed",
    output,
    durationMs: Date.now() - startedAt,
  });
}
