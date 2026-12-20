import { accountsEnabled } from "@/lib/auth/redis";
import { readSession } from "@/lib/auth/session";
import { accountStillExists, recordMessage } from "@/lib/auth/users";
import { runOrchestration } from "@/lib/orchestrator/run";
import { AGENT_BY_ID } from "@/lib/agents/catalog";
import { FILE_LIMITS, HISTORY_LIMITS, IMAGE_LIMITS, type AgentId, type HistoryTurn, type RunEvent, type RunRequest } from "@/lib/orchestrator/types";
import { parseCsv } from "@/lib/tools/csv-parse";
import type { Upload } from "@/lib/tools/types";

const MAX_TASK_LENGTH = 2000;

/**
 * POST /api/run
 * Starts an orchestrated run and streams its events as newline-delimited JSON,
 * one RunEvent per line, until the run finishes.
 */
export async function POST(request: Request) {
  // With accounts switched on, only signed-in people can use the agents (and the free AI quota).
  const session = accountsEnabled() ? readSession(request) : null;
  if (accountsEnabled() && !session) {
    return Response.json({ error: "Please sign in to use NEWUS." }, { status: 401 });
  }
  // An account the admin removed must stop working at once, even with a cookie that has not expired.
  if (session && !(await accountStillExists(session).catch(() => true))) {
    return Response.json({ error: "This account is no longer active." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Partial<RunRequest> | null;
  const task = typeof body?.task === "string" ? body.task.trim() : "";

  if (task.length < 2) {
    return Response.json({ error: "Describe the task in a few words first." }, { status: 400 });
  }
  if (task.length > MAX_TASK_LENGTH) {
    return Response.json({ error: `Tasks are limited to ${MAX_TASK_LENGTH} characters.` }, { status: 400 });
  }

  // Keep only known agent ids, without duplicates.
  const agents = Array.isArray(body?.agents)
    ? [...new Set(body.agents.filter((id): id is AgentId => typeof id === "string" && Object.hasOwn(AGENT_BY_ID, id)))]
    : [];

  // Conversation memory comes from the browser. Trust nothing about its shape or size.
  const history: HistoryTurn[] = (Array.isArray(body?.history) ? body.history : [])
    .filter((turn): turn is HistoryTurn => typeof turn?.task === "string" && typeof turn?.reply === "string")
    .slice(-HISTORY_LIMITS.turns)
    .map((turn) => ({
      task: turn.task.slice(0, HISTORY_LIMITS.taskChars),
      reply: turn.reply.slice(0, HISTORY_LIMITS.replyChars),
    }));

  // An attached file arrives as text. Check its size, parse it, and cut it to the limits.
  let upload: Upload | undefined;
  if (body?.file !== undefined && body.file !== null) {
    const { name, text } = body.file as { name?: unknown; text?: unknown };
    if (typeof name !== "string" || typeof text !== "string") {
      return Response.json({ error: "The attached file could not be read." }, { status: 400 });
    }
    if (text.length > FILE_LIMITS.chars) {
      return Response.json({ error: "The attached file is too large. The limit is about 1 MB." }, { status: 413 });
    }
    const parsed = parseCsv(text);
    const columns = Object.keys(parsed[0] ?? {}).slice(0, FILE_LIMITS.columns);
    if (parsed.length === 0 || columns.length === 0) {
      return Response.json(
        { error: "No rows were found in the attached file. It needs a header row followed by data rows." },
        { status: 400 },
      );
    }
    upload = {
      name: name.slice(0, FILE_LIMITS.nameChars) || "attached file",
      columns,
      rows: parsed.slice(0, FILE_LIMITS.rows).map((row) => Object.fromEntries(columns.map((column) => [column, row[column] ?? ""]))),
      totalRows: parsed.length,
    };
  }

  // A pasted picture arrives as a data URL. Accept only ordinary image types of a sane size.
  let image: string | undefined;
  if (body?.image !== undefined && body.image !== null) {
    const dataUrl = (body.image as { dataUrl?: unknown }).dataUrl;
    if (typeof dataUrl !== "string" || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
      return Response.json({ error: "The picture could not be read. Use a JPEG, PNG or WebP image." }, { status: 400 });
    }
    if (dataUrl.length > IMAGE_LIMITS.dataUrlChars) {
      return Response.json({ error: "The picture is too large to send." }, { status: 413 });
    }
    image = dataUrl;
  }

  // Counted for the admin page. Only the count is kept, never what was asked.
  if (session) await recordMessage(session.email);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const emit = (event: RunEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          open = false; // The browser went away.
        }
      };

      try {
        await runOrchestration(
          { task, simulateFailure: body?.simulateFailure === true, pace: body?.pace === "fast" ? "fast" : "normal", agents, history },
          emit,
          request.signal,
          upload,
          image,
        );
      } catch (error) {
        if (!request.signal.aborted) {
          emit({ type: "run_failed", at: Date.now(), error: error instanceof Error ? error.message : "Unexpected error." });
        }
      } finally {
        open = false;
        try {
          controller.close();
        } catch {
          // Already closed by a disconnect.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
