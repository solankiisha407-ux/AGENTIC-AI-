"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AGENTS, NEWUS, SAMPLE_TASKS, shortRole } from "@/lib/agents/catalog";
import type { AgentId } from "@/lib/orchestrator/types";
import { buildRunView } from "@/lib/orchestrator/view";
import { say, stopSpeaking, voiceSupported } from "@/lib/voice";
import { useAuth } from "../auth-provider";
import { Avatar } from "../characters";
import { ChatTurn } from "../chat-turn";
import { ArrowIcon, ClipIcon, CrossIcon, MicIcon, SpeakerIcon, SpeakerOffIcon, StopIcon } from "../icons";
import { Timeline } from "../run-panels";
import { useRun } from "../run-provider";
import { TeamBoard } from "../team-board";
import { buttonClasses } from "../ui";

const MAX_LENGTH = 2000;

/** The parts of the browser's speech-recognition object this page uses (it has no built-in TypeScript types). */
interface Dictation {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
interface DictationWindow {
  SpeechRecognition?: new () => Dictation;
  webkitSpeechRecognition?: new () => Dictation;
}

export function WorkspaceScreen() {
  const router = useRouter();
  const {
    current,
    isRunning,
    draft,
    setDraft,
    start,
    stop,
    provider,
    thread,
    chats,
    activeChatId,
    newConversation,
    openChat,
    openRun,
    attachment,
    attach,
    removeAttachment,
    image,
    attachImage,
    removeImage,
    settings,
    updateSettings,
  } = useRun();
  // The first name of whoever is signed in, so NEWUS can greet them (empty when accounts are off).
  const firstName = (useAuth().user?.name ?? "").trim().split(/\s+/)[0] ?? "";
  const live = provider?.active.live ?? false;

  // The conversation window: remembered exchanges, plus the one in progress (or one that failed).
  const turns = useMemo(
    () => (current && !thread.some((run) => run.id === current.id) ? [...thread, current] : thread),
    [thread, current],
  );
  const latest = turns.length ? turns[turns.length - 1] : null;
  const latestView = useMemo(() => buildRunView(latest), [latest]);
  const chatName = chats.find((chat) => chat.id === activeChatId)?.title ?? "New chat";

  // "Choose agents" mode: the user ticks who works on the message instead of the orchestrator deciding.
  const [manual, setManual] = useState(false);
  const [picked, setPicked] = useState<AgentId[]>([]);
  const needsPick = manual && picked.length === 0;
  // A picture can be sent with no words at all; it is then simply described.
  const canSubmit = (draft.trim().length >= 2 || image !== null) && !isRunning && !needsPick;

  const send = (typed: string) => {
    const text = typed.trim().length >= 2 ? typed : image ? "What is in this picture?" : "";
    if (!text || isRunning || needsPick) return;
    start(text, manual ? picked : []);
    setDraft(""); // The message moves into the conversation and the box is ready for the next one.
  };

  // Attaching a file: by the paperclip button or by dropping it on the message box.
  const fileInput = useRef<HTMLInputElement>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const addFile = async (file: File | undefined) => {
    if (!file) return;
    // Pictures go to Sage for this one message; spreadsheets stay attached for Digit.
    setFileError(file.type.startsWith("image/") ? await attachImage(file) : await attach(file));
  };

  // Voice: the team reads its answers aloud. Checked after loading, because only the browser knows.
  const [canSpeak, setCanSpeak] = useState(false);
  const [canListen, setCanListen] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser abilities are unknown while the page is prepared on the server
    setCanSpeak(voiceSupported());
    setCanListen("SpeechRecognition" in window || "webkitSpeechRecognition" in window);
  }, []);
  const toggleVoice = () => {
    const on = !settings.voice;
    updateSettings({ voice: on });
    stopSpeaking();
    // Speaking straight away confirms the switch, and phones only allow speech that starts from a tap.
    if (on) say("newus", `${firstName ? `Hi ${firstName}. ` : ""}Voice is on. I'll read the answers to you.`);
  };

  // Dictation: speak into the microphone and the words appear in the message box.
  const recognition = useRef<Dictation | null>(null);
  const [listening, setListening] = useState(false);
  const toggleMic = () => {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Recogniser = (window as unknown as DictationWindow).SpeechRecognition ?? (window as unknown as DictationWindow).webkitSpeechRecognition;
    if (!Recogniser) return;
    stopSpeaking(); // So the microphone does not pick up the team talking.
    const session = new Recogniser();
    const before = draft.trim();
    session.lang = navigator.language || "en-IN";
    session.interimResults = true;
    session.continuous = false;
    session.onresult = (event) => {
      const heard = Array.from(event.results, (result) => result[0].transcript).join(" ").trim();
      setDraft(before ? `${before} ${heard}` : heard);
    };
    session.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setFileError("The microphone is blocked for this site. Allow it in the browser's address bar, then try again.");
      } else if (event.error !== "no-speech" && event.error !== "aborted") {
        setFileError("The microphone could not be used just now. Try again.");
      }
    };
    session.onend = () => setListening(false);
    recognition.current = session;
    setFileError(null);
    setListening(true);
    try {
      session.start();
    } catch {
      setListening(false);
    }
  };

  const togglePick = (agentId: AgentId) =>
    setPicked((list) => (list.includes(agentId) ? list.filter((id) => id !== agentId) : [...list, agentId]));

  // Keep the newest exchange in view when a message is sent or a saved chat is opened.
  const lastTurn = useRef<HTMLLIElement>(null);
  useEffect(() => {
    lastTurn.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [turns.length, activeChatId]);

  const team = (
    <TeamBoard
      run={latest}
      view={latestView}
      manual={manual}
      picked={picked}
      locked={isRunning}
      onManualChange={setManual}
      onToggle={togglePick}
    />
  );

  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_21rem] xl:gap-8">
      {/* ------------------------------ Conversation window ------------------------------ */}
      <div className="flex min-h-[calc(100dvh-5.5rem)] min-w-0 flex-col sm:min-h-[calc(100dvh-7.5rem)] lg:min-h-[calc(100dvh-6rem)]">
        <div className="flex flex-wrap items-center gap-3 border-b border-line pb-3 lg:pb-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-fog">Conversation</p>
            <h1 className="truncate text-lg font-semibold text-snow">{chatName}</h1>
          </div>

          {/* On small screens the saved-chat list in the sidebar is hidden, so offer it here. */}
          {chats.length ? (
            <label className="hidden">
              <span className="sr-only">Open a saved chat</span>
              <select
                value={activeChatId ?? ""}
                disabled={isRunning}
                onChange={(event) => (event.target.value ? openChat(event.target.value) : newConversation())}
                className="max-w-40 rounded-full border border-line bg-ink-850 px-3 py-2 text-sm text-snow"
              >
                <option value="">New chat</option>
                {chats.map((chat) => (
                  <option key={chat.id} value={chat.id}>
                    {chat.title}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div className="hidden items-center gap-3 lg:flex">
            <Link href="/" target="_blank" rel="noopener" className={buttonClasses.secondary} title="Open a separate chat in a new browser tab">
              New window
            </Link>
            <button type="button" onClick={newConversation} disabled={isRunning || turns.length === 0} className={buttonClasses.secondary}>
              + New chat
            </button>
          </div>
        </div>

        {/* On smaller screens the agent team folds away above the conversation. */}
        <details className="group mt-4 xl:hidden">
          <summary className="cursor-pointer list-none rounded-xl border border-line bg-ink-900/70 px-4 py-2.5 text-sm text-mist">
            <span className="font-medium text-snow">Agent team</span>
            <span className="ml-2 text-xs text-fog group-open:hidden">Tap to see who is working</span>
          </summary>
          <div className="mt-3">{team}</div>
        </details>

        {turns.length === 0 ? (
          /* Empty chat: introduce NEWUS and offer starting points. */
          <div className="flex flex-1 flex-col justify-center py-3 sm:py-5">
            <div className="flex flex-col items-center text-center">
              <Avatar who="newus" pose="portrait" expression="happy" lively className="h-24 w-20 sm:h-32 sm:w-28" />
              <p className="mt-3 text-xs font-medium uppercase tracking-[0.18em] text-fog">{NEWUS.role}</p>
              <h2 className="mt-1 text-balance text-2xl font-semibold tracking-tight text-snow sm:text-3xl">
                Hi{firstName ? ` ${firstName}` : ""}, I&apos;m <span className="text-gradient">NEWUS</span>. Meet my team.
              </h2>
              <p className="mt-2 max-w-xl text-pretty text-sm leading-6 text-mist">
                Say hello, ask a question or hand over a task. I answer conversation myself and bring in the right
                specialists when there is real work to do.
              </p>
            </div>

            {/* The five specialists. Choosing one drops a task for that agent into the message box. */}
            <ul className="-mx-3 mt-5 flex snap-x gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:grid sm:grid-cols-5 sm:gap-3 sm:overflow-visible sm:px-0 sm:pb-0">
              {AGENTS.map((agent) => (
                <li key={agent.id} className="w-[6.4rem] shrink-0 snap-start sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setDraft(agent.sampleTask)}
                    title={`Put a task for ${agent.persona.name} in the message box`}
                    className="group flex w-full flex-col items-center rounded-2xl border border-line bg-ink-900/60 px-1.5 pb-2.5 pt-2.5 text-center transition duration-300 hover:-translate-y-1 hover:bg-ink-900 sm:px-3 sm:pb-3 sm:pt-3"
                  >
                    <Avatar who={agent.id} color={agent.accent} pose="portrait" className="h-20 w-[4.25rem] transition duration-300 group-hover:scale-105 sm:h-28 sm:w-24" />
                    <span className="mt-2 text-sm font-semibold sm:text-base" style={{ color: agent.accent }}>
                      {agent.persona.name}
                    </span>
                    <span className="text-[0.7rem] font-medium leading-4 text-mist sm:text-xs">{shortRole(agent)}</span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {SAMPLE_TASKS.map((sample, index) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => send(sample)}
                  disabled={isRunning || needsPick}
                  // Two suggestions are enough on a phone; the rest appear on wider screens.
                  className={`${index > 1 ? "hidden sm:block" : ""} max-w-full truncate rounded-full border border-line bg-ink-850 px-3.5 py-2 text-left text-xs text-mist transition hover:border-iris/60 hover:text-snow disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ol className="flex-1 space-y-6 py-4 sm:space-y-8 sm:py-6" aria-label="Conversation">
            {turns.map((run, index) => (
              <li key={run.id} ref={index === turns.length - 1 ? lastTurn : undefined} className="scroll-mt-20 lg:scroll-mt-6">
                <ChatTurn
                  run={run}
                  onOpenExecution={() => {
                    openRun(run.id);
                    router.push("/execution");
                  }}
                />
              </li>
            ))}
          </ol>
        )}

        {/* ------------------------------ Message box, fixed to the bottom ------------------------------ */}
        <div className="sticky bottom-0 z-10 -mx-1 bg-gradient-to-t from-ink-950 from-70% to-transparent px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-5 sm:pb-3 sm:pt-6">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send(draft);
            }}
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes("Files")) {
                event.preventDefault();
                setDragging(true);
              }
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              void addFile(event.dataTransfer.files[0]);
            }}
            className={`overflow-hidden rounded-2xl border bg-ink-900/95 shadow-2xl shadow-black/40 backdrop-blur transition-colors focus-within:border-electric/50 ${
              dragging ? "border-aqua" : "border-line"
            }`}
          >
            <input
              ref={fileInput}
              type="file"
              accept=".xlsx,.xlsm,.csv,.tsv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,image/png,image/jpeg,image/webp"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(event) => {
                void addFile(event.target.files?.[0]);
                event.target.value = ""; // Allow choosing the same file again.
              }}
            />

            {attachment ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line/70 px-4 py-2.5">
                <span className="flex min-w-0 items-center gap-2 rounded-full border border-aqua/40 bg-aqua/10 py-1 pl-3 pr-1 text-xs text-cyan-100">
                  <ClipIcon className="size-3.5 shrink-0" />
                  <span className="truncate font-medium">{attachment.name}</span>
                  <span className="shrink-0 text-cyan-200/70">
                    {attachment.rows.toLocaleString()} rows × {attachment.columns} columns
                    {attachment.sheet ? ` · ${attachment.sheet}` : ""}
                  </span>
                  <button
                    type="button"
                    onClick={removeAttachment}
                    disabled={isRunning}
                    aria-label={`Remove ${attachment.name}`}
                    className="grid size-5 shrink-0 place-items-center rounded-full text-cyan-100 transition hover:bg-aqua/25 disabled:cursor-not-allowed"
                  >
                    <CrossIcon className="size-3" />
                  </button>
                </span>
                <span className="text-xs leading-5 text-fog">
                  Digit will analyse this file. Its figures are sent to the server{live ? " and the AI provider" : ""}, so
                  don&apos;t attach confidential data.
                </span>
              </div>
            ) : null}
            {image ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line/70 px-4 py-2.5">
                <span className="relative shrink-0">
                  {/* A local preview of the pasted picture; next/image is for files served by the site. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image.thumb} alt="The picture you are about to send" className="h-14 w-auto max-w-28 rounded-lg border border-violet-400/40 object-cover" />
                  <button
                    type="button"
                    onClick={removeImage}
                    disabled={isRunning}
                    aria-label="Remove the picture"
                    className="absolute -right-2 -top-2 grid size-5 place-items-center rounded-full border border-line bg-ink-800 text-snow transition hover:bg-rose-500/60 disabled:cursor-not-allowed"
                  >
                    <CrossIcon className="size-3" />
                  </button>
                </span>
                <span className="min-w-0 flex-1 text-xs leading-5 text-fog">
                  <span className="font-medium text-violet-200">Picture ready.</span> Sage will look at it when you send. It goes
                  to the server{live ? " and the AI provider" : ""}, so don&apos;t send anything confidential.
                  {provider && !provider.vision ? (
                    <span className="block text-amber-200/90">
                      No connected AI provider can read pictures yet, so NEWUS will not be able to see it. A Google Gemini key adds this.
                    </span>
                  ) : null}
                </span>
              </div>
            ) : null}
            {fileError ? (
              <p role="alert" className="border-b border-line/70 px-4 py-2 text-xs leading-5 text-rose-200">
                {fileError}
              </p>
            ) : null}
            <label htmlFor="task" className="sr-only">
              Message NEWUS
            </label>
            <div className="flex items-end gap-2 px-3 pt-2.5 sm:gap-3 sm:px-4 sm:pt-3">
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={isRunning}
                aria-label="Attach a picture, or an Excel or CSV file"
                title="Attach a picture, or an Excel or CSV file. You can also paste a picture with Ctrl + V."
                className="mb-1 grid size-10 shrink-0 place-items-center rounded-full border border-line text-mist transition hover:border-aqua/60 hover:text-snow disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ClipIcon className="size-[1.1rem]" />
              </button>
              {canListen ? (
                <button
                  type="button"
                  onClick={toggleMic}
                  disabled={isRunning}
                  aria-label={listening ? "Stop listening" : "Speak your message"}
                  aria-pressed={listening}
                  title={listening ? "Listening… tap to stop" : "Speak your message"}
                  className={`mb-1 grid size-10 shrink-0 place-items-center rounded-full border transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    listening ? "animate-halo border-rose-400/70 bg-rose-500/20 text-rose-100" : "border-line text-mist hover:border-aqua/60 hover:text-snow"
                  }`}
                >
                  <MicIcon className="size-[1.1rem]" />
                </button>
              ) : null}
              <textarea
                id="task"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onPaste={(event) => {
                  // Ctrl + V with a picture on the clipboard (a screenshot, a copied image) attaches it.
                  const pasted = Array.from(event.clipboardData.files).find((file) => file.type.startsWith("image/"));
                  if (pasted) {
                    event.preventDefault();
                    void addFile(pasted);
                  }
                }}
                onKeyDown={(event) => {
                  // Enter sends; Shift + Enter adds a new line. (Not while an input method is composing text.)
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    send(draft);
                  }
                }}
                rows={2}
                maxLength={MAX_LENGTH}
                // The surrounding box shows focus with its border, so the inner outline is switched off.
                style={{ outline: "none" }}
                placeholder={
                  image
                    ? "Ask about this picture, or just press Send"
                    : attachment
                    ? "Ask about this file"
                    : turns.length
                      ? listening
                        ? "Listening…"
                        : "Reply, ask a follow-up, or give a new task"
                      : listening
                        ? "Listening…"
                        : "Say hi, ask a question, or give a task"
                }
                className="block max-h-48 min-h-12 w-full resize-none bg-transparent py-1 text-base leading-7 text-snow outline-none placeholder:text-fog/70"
              />
              {isRunning ? (
                <button type="button" onClick={stop} aria-label="Stop" className={`${buttonClasses.danger} mb-1 shrink-0`}>
                  <StopIcon className="size-4" />
                  <span className="hidden sm:inline">Stop</span>
                </button>
              ) : (
                <button type="submit" disabled={!canSubmit} aria-label="Send" className={`${buttonClasses.primary} mb-1 shrink-0`}>
                  <span className="hidden sm:inline">Send</span>
                  <ArrowIcon className="size-4" />
                </button>
              )}
            </div>
            <div className="flex items-start gap-3 px-4 pb-2.5 pt-1.5">
            <p className="min-w-0 flex-1 text-xs leading-5 text-fog">
              {needsPick ? (
                <span className="font-medium text-amber-200">Tick at least one agent in the Agent team panel, or switch back to Auto. </span>
              ) : live ? (
                <span className="font-medium text-emerald-200">Live AI. </span>
              ) : (
                <span className="font-medium text-amber-200">Mock mode: written text is simulated. </span>
              )}
              {thread.length
                ? `Remembers ${thread.length} earlier ${thread.length === 1 ? "exchange" : "exchanges"} in this chat. `
                : ""}
              <span className="hidden sm:inline">Enter to send, Shift + Enter for a new line.</span>
            </p>
            {canSpeak ? (
              <button
                type="button"
                onClick={toggleVoice}
                aria-pressed={settings.voice}
                title={settings.voice ? "The team reads answers aloud. Tap to turn off." : "Have the team read answers aloud"}
                className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  settings.voice ? "border-aqua/60 bg-aqua/15 text-cyan-100" : "border-line text-fog hover:text-snow"
                }`}
              >
                {settings.voice ? <SpeakerIcon className="size-3.5" /> : <SpeakerOffIcon className="size-3.5" />}
                Voice {settings.voice ? "on" : "off"}
              </button>
            ) : null}
            </div>
          </form>
        </div>
      </div>

      {/* ------------------------------ Agents and live activity ------------------------------ */}
      <aside className="hidden space-y-5 xl:sticky xl:top-8 xl:block xl:max-h-[calc(100dvh-4rem)] xl:self-start xl:overflow-y-auto xl:pr-1">
        {team}
        <Timeline run={latest} />
      </aside>
    </div>
  );
}
