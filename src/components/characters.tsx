import { useId } from "react";
import type { AgentId } from "@/lib/orchestrator/types";

/**
 * Original character avatars for NEWUS and the five agents. Each is a small robot
 * face drawn in SVG, in the agent's own colour, with one feature that hints at its job.
 */

export type CharacterId = AgentId | "newus";

const INK = "#0b1020";

function Eyes({ children }: { children: React.ReactNode }) {
  return <g className="avatar-eyes">{children}</g>;
}

const FACES: Record<CharacterId, (gradientId: string) => React.ReactNode> = {
  // NEWUS, the team lead: gradient head with a headset.
  // The gradient needs an id of its own per avatar: a second copy elsewhere on the page
  // (for example in a hidden panel) would otherwise leave this one unpainted.
  newus: (gradientId) => (
    <>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="0.6" stopColor="#4f7dff" />
          <stop offset="1" stopColor="#2dd4e6" />
        </linearGradient>
      </defs>
      <rect x="10" y="12" width="28" height="26" rx="9" fill={`url(#${gradientId})`} />
      <path d="M9 25a15 15 0 0 1 30 0" fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="6.5" y="23" width="4.5" height="8" rx="2.2" fill="#fff" fillOpacity="0.9" />
      <rect x="37" y="23" width="4.5" height="8" rx="2.2" fill="#fff" fillOpacity="0.9" />
      <Eyes>
        <circle cx="19" cy="24.5" r="3" fill="#fff" />
        <circle cx="29" cy="24.5" r="3" fill="#fff" />
        <circle cx="19.4" cy="24.8" r="1.4" fill={INK} />
        <circle cx="29.4" cy="24.8" r="1.4" fill={INK} />
      </Eyes>
      <path d="M19.5 31q4.5 3.5 9 0" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),

  // Sage, research: round head, big round glasses, a thinking antenna.
  research: () => (
    <>
      <path d="M24 13V8.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="24" cy="7" r="2.2" fill="currentColor" />
      <circle cx="24" cy="26" r="13" fill="currentColor" />
      <circle cx="18.6" cy="25" r="5" fill={INK} stroke="#fff" strokeWidth="1.5" />
      <circle cx="29.4" cy="25" r="5" fill={INK} stroke="#fff" strokeWidth="1.5" />
      <path d="M23.4 24.4h1.2" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
      <Eyes>
        <circle cx="18.9" cy="25.2" r="1.8" fill="#fff" />
        <circle cx="29.7" cy="25.2" r="1.8" fill="#fff" />
      </Eyes>
      <path d="M21 33.5q3 2 6 0" fill="none" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
    </>
  ),

  // Digit, data analyst: square head, a visor, and a bar chart on top.
  analyst: () => (
    <>
      <rect x="17.5" y="9" width="3" height="6" rx="1" fill="currentColor" />
      <rect x="22.5" y="5.5" width="3" height="9.5" rx="1" fill="currentColor" />
      <rect x="27.5" y="10.5" width="3" height="4.5" rx="1" fill="currentColor" />
      <rect x="11" y="14" width="26" height="24" rx="7" fill="currentColor" />
      <rect x="14" y="20.5" width="20" height="9" rx="4.5" fill={INK} />
      <Eyes>
        <circle cx="20" cy="25" r="1.9" fill="#a5f3fc" />
        <circle cx="28" cy="25" r="1.9" fill="#a5f3fc" />
      </Eyes>
      <path d="M20 33.5h8" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),

  // Pitch, marketing: wide smile and an antenna sending out signal waves.
  marketing: () => (
    <>
      <path d="M24 15v-4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="24" cy="9" r="2.2" fill="currentColor" />
      <path d="M29.5 6q3 3 0 6M33 3.5q5.5 5.5 0 11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="12" y="15" width="24" height="23" rx="11" fill="currentColor" />
      <Eyes>
        <circle cx="19.5" cy="24.5" r="3.1" fill="#fff" />
        <circle cx="28.5" cy="24.5" r="3.1" fill="#fff" />
        <circle cx="20" cy="24.8" r="1.5" fill={INK} />
        <circle cx="29" cy="24.8" r="1.5" fill={INK} />
      </Eyes>
      <path d="M18.5 30.5q5.5 5.5 11 0" fill="none" stroke={INK} strokeWidth="1.9" strokeLinecap="round" />
    </>
  ),

  // Quill, writer: oval head, calm eyes, a feather pen tucked behind the ear.
  writer: () => (
    <>
      <path d="M38 5c-7 1.500-10 7.500-9.500 14.500 5.500-2 9-7 9.500-14.500z" fill="#fff" fillOpacity="0.9" />
      <path d="M36.500 7.500l-8.500 13" stroke={INK} strokeOpacity="0.45" strokeWidth="1" strokeLinecap="round" />
      <ellipse cx="23" cy="27" rx="12" ry="12.500" fill="currentColor" />
      <Eyes>
        <circle cx="18.500" cy="25.500" r="2.500" fill="#fff" />
        <circle cx="27.500" cy="25.500" r="2.500" fill="#fff" />
        <circle cx="18.900" cy="25.900" r="1.200" fill={INK} />
        <circle cx="27.900" cy="25.900" r="1.200" fill={INK} />
      </Eyes>
      <path d="M15.500 21.500q3-2 6 0M24.500 21.500q3-2 6 0" fill="none" stroke={INK} strokeWidth="1.400" strokeLinecap="round" />
      <path d="M20 32.500q3 2 6 0" fill="none" stroke={INK} strokeWidth="1.700" strokeLinecap="round" />
    </>
  ),

  // Atlas, report generator: tidy square head, a tick on the forehead, a bow tie.
  report: () => (
    <>
      <rect x="12" y="10" width="24" height="23" rx="6.500" fill="currentColor" />
      <path d="M21 15.200l1.900 1.900 3.600-3.800" fill="none" stroke={INK} strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round" />
      <Eyes>
        <circle cx="19.500" cy="22.500" r="2.700" fill="#fff" />
        <circle cx="28.500" cy="22.500" r="2.700" fill="#fff" />
        <circle cx="19.900" cy="22.800" r="1.300" fill={INK} />
        <circle cx="28.900" cy="22.800" r="1.300" fill={INK} />
      </Eyes>
      <path d="M20.500 28.500h7" stroke={INK} strokeWidth="1.800" strokeLinecap="round" />
      <path d="M24 39l-6.500-3.500v7zM24 39l6.500-3.500v7z" fill="currentColor" />
      <circle cx="24" cy="39" r="1.900" fill="#fff" fillOpacity="0.9" />
    </>
  ),
};

/**
 * A character's face. `color` is the agent's accent colour; NEWUS uses its own gradient.
 * `lively` makes the avatar bob gently, used while that character is working.
 */
export function Avatar({
  who,
  color = "#8b5cf6",
  className = "size-9",
  lively = false,
}: {
  who: CharacterId;
  color?: string;
  className?: string;
  lively?: boolean;
}) {
  const gradientId = useId();
  return (
    <span
      className={`inline-grid shrink-0 place-items-center rounded-xl ${lively ? "animate-bob" : ""} ${className}`}
      style={{ color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 48 48" className="size-full p-[6%]">
        {FACES[who](gradientId)}
      </svg>
    </span>
  );
}
