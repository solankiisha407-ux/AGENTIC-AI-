"use client";

import { reloadTo } from "@/lib/navigate";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ProviderStatus } from "@/lib/llm";
import {
  FILE_LIMITS,
  HISTORY_LIMITS,
  IMAGE_LIMITS,
  type AgentId,
  type HistoryTurn,
  type RunEvent,
  type RunRecord,
} from "@/lib/orchestrator/types";
import { parseCsv } from "@/lib/tools/csv-parse";
import { readWorkbook, WorkbookError } from "@/lib/tools/xlsx-read";
import { createLocalStore } from "@/lib/store/local-store";
import { VoiceNarrator } from "./voice-narrator";

export interface Settings {
  simulateFailure: boolean;
  pace: "fast" | "normal";
  /** Read answers aloud, each character in its own voice. */
  voice: boolean;
}

/** One conversation: the exchanges NEWUS remembers together. */
export interface Chat {
  id: string;
  title: string;
  updatedAt: number;
  /** Finished exchanges, oldest first. */
  runs: RunRecord[];
}

/** A file attached to the open chat. It is kept in memory only and is never saved in the browser. */
export interface Attachment {
  name: string;
  text: string;
  rows: number;
  columns: number;
  /** For a workbook with several sheets: which one was read. */
  sheet?: string;
}

/** A picture waiting to be sent with the next message. */
export interface PendingImage {
  name: string;
  /** Shrunk to a sensible size before sending. */
  dataUrl: string;
  /** A tiny preview, kept with the message in the saved chat. */
  thumb: string;
}

/** Draws the picture onto a canvas no longer than `longest` pixels on its longest side and returns it as a JPEG. */
async function shrink(source: ImageBitmap, longest: number, quality: number): Promise<string> {
  const scale = Math.min(1, longest / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  // A white background, so transparent PNGs do not turn black as JPEGs.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

const DEFAULT_SETTINGS: Settings = { simulateFailure: false, pace: "normal", voice: false };
const HISTORY_LIMIT = 25;
const CHAT_LIMIT = 10;
const RUNS_PER_CHAT = 20;
const NO_RUNS: RunRecord[] = [];
const NO_CHATS: Chat[] = [];

// Everything is kept in this browser's local storage. Nothing is stored on a server.
const historyStore = createLocalStore<RunRecord[]>("newus.history.v1", NO_RUNS);
const chatsStore = createLocalStore<Chat[]>("newus.chats.v1", NO_CHATS);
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
  /** Saved conversations, most recently used first. */
  chats: Chat[];
  /** The open conversation, or null for a new one that has no messages yet. */
  activeChatId: string | null;
  /** Finished exchanges of the open conversation, oldest first. This is what NEWUS remembers. */
  thread: RunRecord[];
  /** Opens a fresh, empty conversation. */
  newConversation(): void;
  openChat(id: string): void;
  deleteChat(id: string): void;
  /** The file attached to this chat, sent with every message until it is removed. */
  attachment: Attachment | null;
  /** Attaches a file. Resolves to an error message when the file cannot be used, otherwise null. */
  attach(file: File): Promise<string | null>;
  removeAttachment(): void;
  /** A picture that will go with the next message only. */
  image: PendingImage | null;
  /** Takes a pasted or chosen picture. Resolves to an error message when it cannot be used, otherwise null. */
  attachImage(file: File): Promise<string | null>;
  removeImage(): void;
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

const chatTitle = (task: string) => {
  const clean = task.trim().replace(/\s+/g, " ");
  return clean.length > 42 ? `${clean.slice(0, 40).trimEnd()}…` : clean;
};

export function RunProvider({ children }: { children: React.ReactNode }) {
  const [current, setCurrent] = useState<RunRecord | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  // The ref is what start() reads (it must not be stale); the state is what screens render.
  const activeChatRef = useRef<string | null>(null);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const attachmentRef = useRef<Attachment | null>(null);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const imageRef = useRef<PendingImage | null>(null);
  const [image, setImage] = useState<PendingImage | null>(null);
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
  const chats = useSyncExternalStore(chatsStore.subscribe, chatsStore.getSnapshot, chatsStore.getServerSnapshot);
  const storedSettings = useSyncExternalStore(
    settingsStore.subscribe,
    settingsStore.getSnapshot,
    settingsStore.getServerSnapshot,
  );
  const settings = useMemo<Settings>(() => ({ ...DEFAULT_SETTINGS, ...storedSettings }), [storedSettings]);
  const thread = useMemo(() => chats.find((chat) => chat.id === activeChatId)?.runs ?? NO_RUNS, [chats, activeChatId]);

  const attach = useCallback(async (file: File): Promise<string | null> => {
    const isWorkbook = /\.(xlsx|xlsm)$/i.test(file.name);
    if (/\.xls$/i.test(file.name)) {
      return "Old .xls workbooks can't be read. In Excel choose File → Save As → Excel Workbook (.xlsx), then attach that.";
    }
    if (!isWorkbook && !/\.(csv|tsv|txt)$/i.test(file.name)) {
      return "Attach an Excel workbook (.xlsx) or a CSV file (.csv, .tsv, or .txt with columns).";
    }
    if (file.size > (isWorkbook ? FILE_LIMITS.workbookBytes : FILE_LIMITS.chars)) {
      return `That file is too large. The limit is about ${isWorkbook ? "5 MB for Excel files" : "1 MB for CSV files"}; try a smaller extract.`;
    }

    let text: string;
    let sheet: string | undefined;
    try {
      if (isWorkbook) {
        // The workbook is opened here in the browser; only the chosen sheet's rows are sent on.
        const result = await readWorkbook(await file.arrayBuffer(), FILE_LIMITS.rows);
        text = result.csv;
        sheet = result.sheetCount > 1 ? `sheet “${result.sheetName}”, 1 of ${result.sheetCount}` : undefined;
      } else {
        text = await file.text();
      }
    } catch (error) {
      return error instanceof WorkbookError ? error.message : "The file could not be read. It may be damaged or password-protected.";
    }

    if (text.length > FILE_LIMITS.chars) {
      return "That sheet has too much data to send. Try a smaller extract, with fewer rows or columns.";
    }
    const rows = parseCsv(text);
    const columns = Object.keys(rows[0] ?? {}).length;
    if (rows.length === 0 || columns === 0) {
      return "No rows were found. The file needs a header row followed by data rows.";
    }
    const next: Attachment = { name: file.name, text, rows: rows.length, columns, sheet };
    attachmentRef.current = next;
    setAttachment(next);
    return null;
  }, []);

  const removeAttachment = useCallback(() => {
    attachmentRef.current = null;
    setAttachment(null);
  }, []);

  const attachImage = useCallback(async (file: File): Promise<string | null> => {
    if (!/^image\/(png|jpeg|webp|gif|bmp)$/i.test(file.type)) {
      return "That kind of picture can't be read. Use a PNG, JPEG or WebP image, or a screenshot.";
    }
    if (file.size > IMAGE_LIMITS.originalBytes) return "That picture is too large. Try one under 20 MB.";
    try {
      // The browser shrinks the picture first, so only a modest JPEG is ever sent.
      const bitmap = await createImageBitmap(file);
      const dataUrl = await shrink(bitmap, IMAGE_LIMITS.longestSide, 0.85);
      const thumb = await shrink(bitmap, 160, 0.7);
      bitmap.close();
      if (dataUrl.length > IMAGE_LIMITS.dataUrlChars) return "That picture is too detailed to send. Try a smaller or cropped one.";
      const next: PendingImage = { name: file.name || "pasted picture", dataUrl, thumb };
      imageRef.current = next;
      setImage(next);
      return null;
    } catch {
      return "The picture could not be opened. It may be damaged or in a format this browser can't read.";
    }
  }, []);

  const removeImage = useCallback(() => {
    imageRef.current = null;
    setImage(null);
  }, []);

  const selectChat = useCallback((id: string | null) => {
    activeChatRef.current = id;
    setActiveChatId(id);
    // A file or picture belongs to the chat it was attached in.
    attachmentRef.current = null;
    setAttachment(null);
    imageRef.current = null;
    setImage(null);
    setCurrent(null);
    setSelectedId(null);
  }, []);

  const start = useCallback(async (rawTask: string, agents: AgentId[] = []) => {
    const task = rawTask.trim();
    if (!task || abortRef.current) return;

    const controller = new AbortController();
    abortRef.current = controller;
    const options = { ...DEFAULT_SETTINGS, ...settingsStore.getSnapshot() };

    // The first message of a new conversation gives it an id; it is saved once an answer arrives.
    let chatId = activeChatRef.current;
    if (!chatId) {
      chatId = `chat-${Date.now()}`;
      activeChatRef.current = chatId;
      setActiveChatId(chatId);
    }
    const conversation = chatId;

    // Memory: the last few exchanges travel with the request, so the server needs no storage.
    const remembered = chatsStore.getSnapshot().find((chat) => chat.id === conversation)?.runs ?? [];
    const memory: HistoryTurn[] = remembered.slice(-HISTORY_LIMITS.turns).map((run) => ({
      task: run.task.slice(0, HISTORY_LIMITS.taskChars),
      reply: (run.output ?? "").slice(0, HISTORY_LIMITS.replyChars),
    }));

    const attached = attachmentRef.current;
    // A picture goes with this one message, then the box is clear again.
    const picture = imageRef.current;
    imageRef.current = null;
    setImage(null);

    let record: RunRecord = {
      id: `pending-${Date.now()}`,
      task,
      mode: "mock",
      startedAt: Date.now(),
      status: "running",
      events: [],
      fileName: attached?.name,
      imageThumb: picture?.thumb,
    };
    setSelectedId(null);
    setCurrent(record);

    try {
      const response = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task,
          simulateFailure: options.simulateFailure,
          pace: options.pace,
          agents,
          history: memory,
          file: attached ? { name: attached.name, text: attached.text } : undefined,
          image: picture ? { name: picture.name, dataUrl: picture.dataUrl } : undefined,
        }),
        signal: controller.signal,
      });
      if (response.status === 401) {
        reloadTo("/login");
        throw new Error("Your sign-in has expired. Please sign in again.");
      }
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

      // Only exchanges that produced an answer are remembered as part of the conversation.
      if (finished.output) {
        const saved = chatsStore.getSnapshot();
        const existing = saved.find((chat) => chat.id === conversation);
        const chat: Chat = {
          id: conversation,
          title: existing?.title ?? chatTitle(task),
          updatedAt: Date.now(),
          runs: [...(existing?.runs ?? []), finished].slice(-RUNS_PER_CHAT),
        };
        chatsStore.set([chat, ...saved.filter((entry) => entry.id !== conversation)].slice(0, CHAT_LIMIT));
      }

      historyStore.set(
        [finished, ...historyStore.getSnapshot().filter((run) => run.id !== finished.id)].slice(0, HISTORY_LIMIT),
      );
    }
  }, []);

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const newConversation = useCallback(() => {
    if (abortRef.current) return; // Not while a run is in progress.
    selectChat(null);
    setDraft("");
  }, [selectChat]);

  const openChat = useCallback(
    (id: string) => {
      if (abortRef.current) return;
      selectChat(id);
    },
    [selectChat],
  );

  const deleteChat = useCallback(
    (id: string) => {
      if (abortRef.current) return;
      chatsStore.set(chatsStore.getSnapshot().filter((chat) => chat.id !== id));
      if (activeChatRef.current === id) selectChat(null);
    },
    [selectChat],
  );

  const clearHistory = useCallback(() => {
    if (abortRef.current) return;
    historyStore.set(NO_RUNS);
    chatsStore.set(NO_CHATS);
    selectChat(null);
  }, [selectChat]);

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
      chats,
      activeChatId,
      thread,
      newConversation,
      openChat,
      deleteChat,
      attachment,
      attach,
      removeAttachment,
      image,
      attachImage,
      removeImage,
      openRun: setSelectedId,
      clearHistory,
      settings,
      updateSettings,
      provider,
      providerError,
    };
  }, [
    current,
    selectedId,
    history,
    draft,
    start,
    stop,
    chats,
    activeChatId,
    thread,
    newConversation,
    openChat,
    deleteChat,
    attachment,
    attach,
    removeAttachment,
    image,
    attachImage,
    removeImage,
    clearHistory,
    settings,
    updateSettings,
    provider,
    providerError,
  ]);

  return (
    <RunContext.Provider value={value}>
      <VoiceNarrator run={current} enabled={settings.voice} />
      {children}
    </RunContext.Provider>
  );
}

export function useRun(): RunContextValue {
  const value = useContext(RunContext);
  if (!value) throw new Error("useRun must be used inside <RunProvider>.");
  return value;
}
