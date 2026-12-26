// Voices for NEWUS and the agents, using the speech built into the browser.
//
// Nothing is downloaded and no service or key is involved: the browser (and the device's
// own voices) do the talking. Each character gets a different voice where the device has
// several, and always a different pitch and pace, so they can be told apart by ear.
//
// Browser only.

import type { AgentId } from "@/lib/orchestrator/types";

export type Speaker = AgentId | "newus";

/** How each character sounds: pitch and rate are relative to a normal voice (1 = unchanged). */
const STYLE: Record<Speaker, { pitch: number; rate: number; prefer: "any" | "female" | "male" }> = {
  newus: { pitch: 1.0, rate: 1.0, prefer: "female" },
  research: { pitch: 1.15, rate: 0.94, prefer: "male" },
  analyst: { pitch: 0.78, rate: 1.04, prefer: "male" },
  marketing: { pitch: 1.3, rate: 1.1, prefer: "female" },
  writer: { pitch: 1.05, rate: 0.9, prefer: "female" },
  report: { pitch: 0.68, rate: 0.96, prefer: "male" },
};

const SPEAKERS = Object.keys(STYLE) as Speaker[];

export function voiceSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

/* ------------------------------------------------------------------ */
/* What is being said right now, so the interface can show it          */
/* ------------------------------------------------------------------ */

export interface VoiceState {
  /** The character speaking, or null when silent. */
  speaker: Speaker | null;
  /** An id chosen by the caller for the thing being read (for example one chat bubble). */
  item: string | null;
}

const SILENT: VoiceState = { speaker: null, item: null };
let state: VoiceState = SILENT;
const listeners = new Set<() => void>();

function setState(next: VoiceState) {
  if (next.speaker === state.speaker && next.item === state.item) return;
  state = next;
  listeners.forEach((listener) => listener());
}

/** For React's useSyncExternalStore. */
export const voiceStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: () => state,
  getServerSnapshot: () => SILENT,
};

/* ------------------------------------------------------------------ */
/* Choosing a voice for each character                                 */
/* ------------------------------------------------------------------ */

const FEMALE = /female|woman|zira|samantha|heera|neerja|aria|jenny|sonia|libby|natasha|swara|ananya|kalpana|veena|karen|moira|tessa|susan|hazel|google uk english female/i;
const MALE = /\bmale\b|\bman\b|david|mark|ravi|prabhat|guy|ryan|william|george|daniel|alex|fred|rishi|hemant|madhur|google uk english male/i;

let assigned: Map<Speaker, SpeechSynthesisVoice | null> | null = null;

function assignVoices(): Map<Speaker, SpeechSynthesisVoice | null> {
  const all = window.speechSynthesis.getVoices();
  // English voices, with the user's own variety of English first (for example en-IN before en-US).
  const locale = (navigator.language || "en").toLowerCase();
  const english = all
    .filter((voice) => voice.lang.toLowerCase().startsWith("en"))
    .sort((a, b) => Number(b.lang.toLowerCase() === locale) - Number(a.lang.toLowerCase() === locale));
  const pool = english.length ? english : all;

  const map = new Map<Speaker, SpeechSynthesisVoice | null>();
  const used = new Set<SpeechSynthesisVoice>();
  for (const speaker of SPEAKERS) {
    const want = STYLE[speaker].prefer;
    const fits = (voice: SpeechSynthesisVoice) => (want === "female" ? FEMALE.test(voice.name) : want === "male" ? MALE.test(voice.name) : true);
    // Best: an unused voice of the right kind. Then any unused voice. Then reuse one (pitch still differs).
    const pick = pool.find((voice) => !used.has(voice) && fits(voice)) ?? pool.find((voice) => !used.has(voice)) ?? pool.find(fits) ?? pool[0] ?? null;
    if (pick) used.add(pick);
    map.set(speaker, pick);
  }
  return map;
}

function voiceFor(speaker: Speaker): SpeechSynthesisVoice | null {
  // Voices load a moment after the page does, so an empty first answer is not kept.
  if (!assigned || [...assigned.values()].every((voice) => voice === null)) assigned = assignVoices();
  return assigned.get(speaker) ?? null;
}

if (voiceSupported()) {
  window.speechSynthesis.addEventListener?.("voiceschanged", () => {
    assigned = null;
  });
}

/* ------------------------------------------------------------------ */
/* Turning an answer into something worth hearing                      */
/* ------------------------------------------------------------------ */

/**
 * Strips Markdown down to plain sentences. Tables are skipped (a grid of numbers read
 * aloud is noise), and long answers are cut at a sentence end with a pointer to the screen.
 */
export function toSpeech(markdown: string, maxChars = 650): string {
  const lines = markdown
    .split("\n")
    .filter((line) => !line.trim().startsWith("|") && !line.trim().startsWith("```"))
    .map((line) =>
      line
        .replace(/^#{1,6}\s+(.*)$/, "$1.")
        .replace(/^>\s?/, "")
        .replace(/^\s*(-|\d+\.)\s+/, "")
        .replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/g, "$1")
        .replace(/\[\d+\]/g, "")
        .replace(/[*_`#]/g, "")
        .trim(),
    )
    .filter(Boolean)
    .map((line) => (/[.!?:]$/.test(line) ? line : `${line}.`));

  const text = lines.join(" ").replace(/\s+/g, " ").replace(/\.\./g, ".").trim();
  if (text.length <= maxChars) return text;
  const cut = text.slice(0, maxChars);
  const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("? "), cut.lastIndexOf("! "));
  return `${(end > 200 ? cut.slice(0, end + 1) : cut).trim()} The rest is on screen.`;
}

/** Some browsers stop speaking part-way through a long passage, so speak sentence by sentence. */
function chunks(text: string): string[] {
  const parts: string[] = [];
  let current = "";
  for (const sentence of text.match(/.+?(?:[.!?]+\s+|$)/g) ?? [text]) {
    if (current && (current + sentence).length > 180) {
      parts.push(current.trim());
      current = "";
    }
    current += sentence;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

/* ------------------------------------------------------------------ */
/* Speaking                                                            */
/* ------------------------------------------------------------------ */

interface Line {
  speaker: Speaker;
  text: string;
  item: string | null;
}

let queue: Line[] = [];
let talking = false;
let generation = 0; // Bumped by stop(), so that lines from before a stop are abandoned.
// Kept here while it is spoken: some browsers drop an utterance nobody holds, and then never say it has ended.
const holding: { utterance: SpeechSynthesisUtterance | null } = { utterance: null };

function next() {
  const line = queue.shift();
  if (!line) {
    talking = false;
    setState(SILENT);
    return;
  }
  talking = true;
  setState({ speaker: line.speaker, item: line.item });

  const mine = generation;
  const parts = chunks(line.text);
  const style = STYLE[line.speaker];
  const voice = voiceFor(line.speaker);

  const sayPart = (index: number) => {
    if (mine !== generation) return;
    if (index >= parts.length) {
      next();
      return;
    }
    try {
      const utterance = new SpeechSynthesisUtterance(parts[index]);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }
      utterance.pitch = style.pitch;
      utterance.rate = style.rate;
      utterance.onend = () => sayPart(index + 1);
      utterance.onerror = () => sayPart(index + 1); // Skip a part the browser refuses, and carry on.
      holding.utterance = utterance;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Speech is an extra: if the browser will not do it, fall silent and leave the page working.
      stopSpeaking();
    }
  };
  sayPart(0);
}

/** Adds a line to what is being said. Lines are spoken in order, one character at a time. */
export function say(speaker: Speaker, text: string, item: string | null = null): void {
  const clean = text.trim();
  if (!voiceSupported() || !clean) return;
  queue.push({ speaker, text: clean, item });
  if (!talking) next();
}

/** Stops speaking at once and forgets anything waiting to be said. */
export function stopSpeaking(): void {
  if (!voiceSupported()) return;
  generation++;
  queue = [];
  talking = false;
  holding.utterance = null;
  window.speechSynthesis.cancel();
  setState(SILENT);
}
