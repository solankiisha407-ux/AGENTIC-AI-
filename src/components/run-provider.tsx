"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ProviderStatus } from "@/lib/llm";
import { HISTORY_LIMITS, type AgentId, type HistoryTurn, type RunEvent, type RunRecord } from "@/lib/orchestrator/types";
import { createLocalStore } from "@/lib/store/local-store";

export interface Settings {
  simulateFailure: boolean;
  pace: "fast" | "normal";
}

const DEFAULT_SETTINGS: Settings = { simulateFailure: false, pace: "normal" };
const HISTORY_LIMIT = 25;
const NO_RUNS: RunRecord[] = [];

const historyStore = createLocalStore<RunRecord[]>("newus.history.v1", NO_RUNS);
const settingsStore = createLocalStore<Partial<Settings>>("newus.settings.v1", DEFAULT_SETTINGS);

interface RunContextValue {
  /** The run started in this session (live or just finished). */
  current: RunRecord | null;
  /** The run the Execution Center shows: one opened from history, or the current run. */
  viewed: RunRecord | null;
  isRunning: boolean;
  history: RunRecord[];
  draft: string;
  setDraft(value: string): void;
  /** Starts a run. Pass agents to choose them by hand; leave empty to let the orchestrator decide. */
  start(task: string, agents?: AgentId[]): void;
  stop(): void;
  /** Finished exchanges of the current conversation, oldest first. This is what NEWUS remembers. */
  thread: RunRecord[];
  /** Forgets the conversation and clears the workspace. */
  newConversation(): void;
  openRun(id: string | null): void;
  clearHistory(): void;
  settings: Settings;
  updateSettings(patch: Partial<Settings>): void;
  /** Which AI provider the server is using. Null until it has loaded. */
  provider: ProviderStatus | null;
  /** True when the provider status could not be loaded. */
  providerError: boolean;
}

const RunContext = createContext<RunContextValue | null>(null);

function applyEvent(record: RunRecord, event: RunEvent): RunRecord {
  const next: RunRecord = { ...record, events: [...record.events, event] };
  if (event.type === "run_started") {
    next.id = event.runId;
    next.mode = event.mode;
  } else if (event.type === "run_completed") {
    next.status = event.status;
    next.output = event.output;
    next.finishedAt = event.at;
  } else if (event.type === "run_failed") {
    next.status = "failed";
    next.error = event.error;
    next.finishedAt = event.at;
  }
  return next;
}

export function RunProvider({ children }: { children: React.ReactNode }) {
  const [current, setCurrent] = useState<RunRecord | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  // The conversation lives in the browser only. The ref is what start() reads; the state is what screens render.
  const threadRef = useRef<RunRecord[]>([]);
  const [thread, setThread] = useState<RunRecord[]>([]);
  const [provider, setProvider] = useState<ProviderStatus | null>(null);
  const [providerError, setProviderError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/status")
      .then((response) => (response.ok ? (response.json() as Promise<ProviderStatus>) : Promise.reject()))
      .then((data) => {
        if (!cancelled) setProvider(data);
      })
      .catch(() => {
        if (!cancelled) setProviderError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const history = useSyncExternalStore(historyStore.subscribe, historyStore.getSnapshot, historyStore.getServerSnapshot);
  const storedSettings = useSyncExternalStore(
    settingsStore.subscribe,
    settingsStore.getSnapshot,
    settingsStore.getServerSnapshot,
  );
  const settings = useMemo<Settings>(() => ({ ...DEFAULT_SETTINGS, ...storedSettings }), [storedSettings]);

  const start = useCallback(async (rawTask: string, agents: AgentId[] = []) => {
    const task = rawTask.trim();
    if (!task || abortRef.current) return;

    const controller = new AbortController();
    abortRef.current = controller;
    const options = { ...DEFAULT_SETTINGS, ...settingsStore.getSnapshot() };

    // Memory: the last few exchanges travel with the request, so the server needs no storage.
    const history: HistoryTurn[] = threadRef.current.slice(-HISTORY_LIMITS.turns).map((run) => ({
      task: run.task.slice(0, HISTORY_LIMITS.taskChars),
      reply: (run.output ?? "").slice(0, HISTORY_LIMITS.replyChars),
    }));

    let record: RunRecord = {
      id: `pending-${Date.now()}`,
      task,
      mode: "mock",
      startedAt: Date.now(),
      status: "running",
      events: [],
    };
    setSelectedId(null);
    setCurrent(record);

    try {
      const response = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, simulateFailure: options.simulateFailure, pace: options.pace, agents, history }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const problem = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(problem?.error ?? `The server answered with status ${response.status}.`);
      }

      // The response is newline-delimited JSON: one event per line.
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline = buffer.indexOf("\n");
        while (newline >= 0) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (line) {
            record = applyEvent(record, JSON.parse(line) as RunEvent);
            setCurrent(record);
          }
          newline = buffer.indexOf("\n");
        }
      }
      if (record.status === "running") {
        record = { ...record, status: "failed", finishedAt: Date.now(), error: "The connection closed before the run finished." };
      }
    } catch (error) {
      record = controller.signal.aborted
        ? { ...record, status: "cancelled", finishedAt: Date.now() }
        : {
            ...record,
            status: "failed",
            finishedAt: Date.now(),
            error: error instanceof Error ? error.message : "Something went wrong while running the task.",
          };
    } finally {
      abortRef.current = null;
      setCurrent(record);
      const finished = record;
      // Only exchanges that produced an answer are worth remembering.
      if (finished.output) {
        threadRef.current = [...threadRef.current, finished];
        setThread(threadRef.current);
      }
      historyStore.set(
        [finished, ...historyStore.getSnapshot().filter((run) => run.id !== finished.id)].slice(0, HISTORY_LIMIT),
      );
    }
  }, []);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const newConversation = useCallback(() => {
    if (abortRef.current) return; // Not while a run is in progress.
    threadRef.current = [];
    setThread([]);
    setCurrent(null);
    setSelectedId(null);
  }, []);

  const clearHistory = useCallback(() => {
    historyStore.set(NO_RUNS);
    setSelectedId(null);
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    settingsStore.set({ ...DEFAULT_SETTINGS, ...settingsStore.getSnapshot(), ...patch });
  }, []);

  const value = useMemo<RunContextValue>(() => {
    const selected = selectedId ? (history.find((run) => run.id === selectedId) ?? null) : null;
    return {
      current,
      viewed: selected ?? current,
      isRunning: current?.status === "running",
      history,
      draft,
      setDraft,
      start,
      stop,
      thread,
      newConversation,
      openRun: setSelectedId,
      clearHistory,
      settings,
      updateSettings,
      provider,
      providerError,
    };
  }, [current, selectedId, history, draft, start, stop, clearHistory, settings, updateSettings, provider, providerError, thread, newConversation]);

  return <RunContext.Provider value={value}>{children}</RunContext.Provider>;
}

export function useRun(): RunContextValue {
  const value = useContext(RunContext);
  if (!value) throw new Error("useRun must be used inside <RunProvider>.");
  return value;
}
