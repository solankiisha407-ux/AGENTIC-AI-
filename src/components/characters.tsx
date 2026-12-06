import { useId } from "react";
import type { AgentId } from "@/lib/orchestrator/types";

/**
 * Original character art for NEWUS and the five agents, drawn in SVG. Each is a
 * friendly robot in the agent's own colour, with one feature that hints at its job:
 * Sage's glasses, Digit's bar chart, Pitch's signal waves, Quill's feather, Atlas's bow tie.
 */

export type CharacterId = AgentId | "newus";

const INK = "#0b1020";
const BLUSH = "#ff9ecb";

/** Paint servers shared by a character: shaded head, shaded body. */
interface Paint {
  head: string;
  body: string;
}

function Eyes({ children }: { children: React.ReactNode }) {
  return <g className="avatar-eyes">{children}</g>;
}

/** A soft highlight that makes a head look rounded instead of flat. */
function Shine({ cx, cy, rx = 5.5, ry = 2.4 }: { cx: number; cy: number; rx?: number; ry?: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#fff" opacity="0.28" transform={`rotate(-22 ${cx} ${cy})`} />;
}

function Cheeks({ y, left, right }: { y: number; left: number; right: number }) {
  return (
    <>
      <circle cx={left} cy={y} r="2.1" fill={BLUSH} opacity="0.5" />
      <circle cx={right} cy={y} r="2.1" fill={BLUSH} opacity="0.5" />
    </>
  );
}

const FACES: Record<CharacterId, (paint: Paint) => React.ReactNode> = {
  // NEWUS, the team lead: gradient head with a headset and microphone.
  newus: ({ head }) => (
    <>
      <rect x="10" y="12" width="28" height="26" rx="9.5" fill={head} />
      <Shine cx={18} cy={16.5} />
      <path d="M9 25a15 15 0 0 1 30 0" fill="none" stroke="#fff" strokeOpacity="0.9" strokeWidth="1.9" strokeLinecap="round" />
      <rect x="6.3" y="22.5" width="4.8" height="8.6" rx="2.4" fill="#fff" />
      <rect x="36.9" y="22.5" width="4.8" height="8.6" rx="2.4" fill="#fff" />
      <path d="M8.700 31q0.300 5.500 7 5.800" fill="none" stroke="#fff" strokeOpacity="0.9" strokeWidth="1.400" strokeLinecap="round" />
      <circle cx="16.300" cy="36.800" r="1.500" fill="#fff" />
      <Eyes>
        <circle cx="19" cy="24.300" r="3.300" fill="#fff" />
        <circle cx="29" cy="24.300" r="3.300" fill="#fff" />
        <circle cx="19.500" cy="24.700" r="1.600" fill={INK} />
        <circle cx="29.500" cy="24.700" r="1.600" fill={INK} />
        <circle cx="20.100" cy="24" r="0.550" fill="#fff" />
        <circle cx="30.100" cy="24" r="0.550" fill="#fff" />
      </Eyes>
      <Cheeks y={29.500} left={14.800} right={33.200} />
      <path d="M20 30.800q4 3.400 8 0" fill="none" stroke="#fff" strokeWidth="1.900" strokeLinecap="round" />
    </>
  ),

  // Sage, research: round head, big round glasses, a glowing idea on the antenna.
  research: ({ head }) => (
    <>
      <path d="M24 13.500V8.500" stroke="currentColor" strokeWidth="1.900" strokeLinecap="round" />
      <circle cx="24" cy="6.800" r="2.600" fill="#fde68a" />
      <circle cx="24" cy="6.800" r="4.400" fill="#fde68a" opacity="0.25" />
      <circle cx="24" cy="26" r="13" fill={head} />
      <Shine cx={18} cy={17.500} />
      <circle cx="18.500" cy="25" r="5.300" fill={INK} stroke="#fff" strokeWidth="1.600" />
      <circle cx="29.500" cy="25" r="5.300" fill={INK} stroke="#fff" strokeWidth="1.600" />
      <path d="M23.500 24.300h1" stroke="#fff" strokeWidth="1.600" strokeLinecap="round" />
      <Eyes>
        <circle cx="18.800" cy="25.300" r="2.200" fill="#fff" />
        <circle cx="29.800" cy="25.300" r="2.200" fill="#fff" />
        <circle cx="19.300" cy="25.600" r="1" fill={INK} />
        <circle cx="30.300" cy="25.600" r="1" fill={INK} />
      </Eyes>
      <Cheeks y={31.800} left={14.300} right={33.700} />
      <path d="M21 34q3 2.200 6 0" fill="none" stroke={INK} strokeWidth="1.700" strokeLinecap="round" />
    </>
  ),

  // Digit, data analyst: square head, a glowing visor, and a bar chart on top.
  analyst: ({ head }) => (
    <>
      <rect x="17" y="9" width="3.400" height="6" rx="1.200" fill="#93c5fd" />
      <rect x="22.300" y="5" width="3.400" height="10" rx="1.200" fill="#a5f3fc" />
      <rect x="27.600" y="10.500" width="3.400" height="4.500" rx="1.200" fill="#93c5fd" />
      <rect x="11" y="14" width="26" height="24" rx="7.500" fill={head} />
      <Shine cx={18} cy={17.800} />
      <rect x="8.700" y="23" width="2.800" height="6" rx="1.400" fill="currentColor" />
      <rect x="36.500" y="23" width="2.800" height="6" rx="1.400" fill="currentColor" />
      <rect x="14" y="20.500" width="20" height="9.500" rx="4.700" fill={INK} />
      <Eyes>
        <circle cx="20" cy="25.200" r="2.200" fill="#67e8f9" />
        <circle cx="28" cy="25.200" r="2.200" fill="#67e8f9" />
        <circle cx="20.600" cy="24.600" r="0.650" fill="#fff" />
        <circle cx="28.600" cy="24.600" r="0.650" fill="#fff" />
      </Eyes>
      <path d="M20.500 33.800q3.500 1.600 7 0" fill="none" stroke={INK} strokeWidth="1.700" strokeLinecap="round" />
    </>
  ),

  // Pitch, marketing: big smile and an antenna sending out signal waves.
  marketing: ({ head }) => (
    <>
      <path d="M24 15.500v-5" stroke="currentColor" strokeWidth="1.900" strokeLinecap="round" />
      <circle cx="24" cy="9" r="2.400" fill="#fff" />
      <path d="M29.500 5.500q3.400 3.500 0 7M33 2.800q6 6.200 0 12.400" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" />
      <path d="M18.500 5.500q-3.400 3.500 0 7" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" opacity="0.6" />
      <rect x="11.500" y="15" width="25" height="23.500" rx="11.500" fill={head} />
      <Shine cx={18.500} cy={19} />
      <Eyes>
        <circle cx="19.300" cy="24.500" r="3.500" fill="#fff" />
        <circle cx="28.700" cy="24.500" r="3.500" fill="#fff" />
        <circle cx="19.900" cy="24.900" r="1.700" fill={INK} />
        <circle cx="29.300" cy="24.900" r="1.700" fill={INK} />
        <circle cx="20.500" cy="24.200" r="0.600" fill="#fff" />
        <circle cx="29.900" cy="24.200" r="0.600" fill="#fff" />
      </Eyes>
      <Cheeks y={30} left={14.800} right={33.200} />
      <path d="M18.800 30.300q5.200 6 10.400 0z" fill={INK} />
      <path d="M21.300 33.300q2.700 1.300 5.400 0" fill="none" stroke="#fda4af" strokeWidth="1.300" strokeLinecap="round" />
    </>
  ),

  // Quill, writer: oval head, gentle eyes, a feather pen tucked behind the ear.
  writer: ({ head }) => (
    <>
      <path d="M39 3.500c-8 1.500-11.500 8.500-11 16.500 6.500-2.500 10.500-8 11-16.500z" fill="#fff" />
      <path d="M39 3.500c-8 1.500-11.500 8.500-11 16.500" fill="none" stroke="currentColor" strokeWidth="0.900" opacity="0.6" />
      <path d="M37.300 6.500l-9.300 14" stroke={INK} strokeOpacity="0.4" strokeWidth="1" strokeLinecap="round" />
      <ellipse cx="23" cy="27" rx="12.300" ry="12.800" fill={head} />
      <Shine cx={17.500} cy={18.500} />
      <path d="M15 20.800q3.300-2.400 6.600 0M24.400 20.800q3.300-2.400 6.600 0" fill="none" stroke={INK} strokeWidth="1.500" strokeLinecap="round" />
      <Eyes>
        <circle cx="18.300" cy="25.800" r="2.900" fill="#fff" />
        <circle cx="27.700" cy="25.800" r="2.900" fill="#fff" />
        <circle cx="18.800" cy="26.200" r="1.400" fill={INK} />
        <circle cx="28.200" cy="26.200" r="1.400" fill={INK} />
        <circle cx="19.300" cy="25.600" r="0.500" fill="#fff" />
        <circle cx="28.700" cy="25.600" r="0.500" fill="#fff" />
      </Eyes>
      <Cheeks y={31} left={14.300} right={31.700} />
      <path d="M20 33q3 2.200 6 0" fill="none" stroke={INK} strokeWidth="1.700" strokeLinecap="round" />
    </>
  ),

  // Atlas, report generator: tidy square head, a tick on the forehead, a bow tie.
  report: ({ head }) => (
    <>
      <rect x="12" y="10" width="24" height="23.500" rx="7" fill={head} />
      <Shine cx={18} cy={13.800} rx={5} ry={2} />
      <rect x="9.700" y="18.500" width="2.800" height="6.500" rx="1.400" fill="currentColor" />
      <rect x="35.500" y="18.500" width="2.800" height="6.500" rx="1.400" fill="currentColor" />
      <circle cx="24" cy="15.300" r="3.200" fill="#fff" opacity="0.92" />
      <path d="M22.400 15.300l1.200 1.200 2.200-2.400" fill="none" stroke={INK} strokeWidth="1.200" strokeLinecap="round" strokeLinejoin="round" />
      <Eyes>
        <circle cx="19.300" cy="23" r="2.900" fill="#fff" />
        <circle cx="28.700" cy="23" r="2.900" fill="#fff" />
        <circle cx="19.800" cy="23.400" r="1.400" fill={INK} />
        <circle cx="29.200" cy="23.400" r="1.400" fill={INK} />
        <circle cx="20.300" cy="22.800" r="0.500" fill="#fff" />
        <circle cx="29.700" cy="22.800" r="0.500" fill="#fff" />
      </Eyes>
      <path d="M20.300 28.800q3.700 2 7.400 0" fill="none" stroke={INK} strokeWidth="1.700" strokeLinecap="round" />
      <path d="M24 38.500l-7-3.700v7.400zM24 38.500l7-3.700v7.400z" fill="#fff" />
      <circle cx="24" cy="38.500" r="2.100" fill="currentColor" stroke="#fff" strokeWidth="1" />
    </>
  ),
};

/**
 * A character.
 * - Default: head only, on a tinted tile. Used in chat bubbles and lists.
 * - `portrait`: head and shoulders on a glowing backdrop. Used where the character is the star.
 * `lively` makes the character bob, used while it is working.
 */
export function Avatar({
  who,
  color = "#8b5cf6",
  className = "size-9",
  lively = false,
  portrait = false,
}: {
  who: CharacterId;
  color?: string;
  className?: string;
  lively?: boolean;
  portrait?: boolean;
}) {
  // Ids must be unique per avatar: a duplicate elsewhere on the page (for example in a
  // hidden panel) would leave this one unpainted.
  const id = useId();
  const headId = `${id}-head`;
  const bodyId = `${id}-body`;
  const paint: Paint = { head: `url(#${headId})`, body: `url(#${bodyId})` };
  const isLead = who === "newus";

  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden ${portrait ? "rounded-3xl border" : "rounded-xl"} ${
        lively ? "animate-bob" : ""
      } ${className}`}
      style={{
        color,
        borderColor: portrait ? `color-mix(in srgb, ${color} 45%, transparent)` : undefined,
        background: portrait
          ? `radial-gradient(circle at 50% 38%, color-mix(in srgb, ${color} 42%, transparent), color-mix(in srgb, ${color} 8%, transparent) 72%)`
          : `color-mix(in srgb, ${color} 18%, transparent)`,
        boxShadow: portrait ? `0 18px 50px -22px ${color}` : undefined,
      }}
      aria-hidden="true"
    >
      <svg viewBox={portrait ? "0 0 48 58" : "0 0 48 48"} className={portrait ? "size-full pt-[6%]" : "size-full p-[5%]"}>
        <defs>
          <linearGradient id={headId} x1="0.150" y1="0" x2="0.850" y2="1">
            {isLead ? (
              <>
                <stop offset="0" stopColor="#a78bfa" />
                <stop offset="0.550" stopColor="#4f7dff" />
                <stop offset="1" stopColor="#22d3ee" />
              </>
            ) : (
              <>
                <stop offset="0" style={{ stopColor: `color-mix(in srgb, ${color} 62%, white)` }} />
                <stop offset="0.550" style={{ stopColor: color }} />
                <stop offset="1" style={{ stopColor: `color-mix(in srgb, ${color} 72%, #1e1b4b)` }} />
              </>
            )}
          </linearGradient>
          <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: `color-mix(in srgb, ${isLead ? "#4f7dff" : color} 78%, #1e1b4b)` }} />
            <stop offset="1" style={{ stopColor: `color-mix(in srgb, ${isLead ? "#4f7dff" : color} 40%, #0b1020)` }} />
          </linearGradient>
        </defs>

        {portrait ? (
          <>
            {/* Neck and shoulders, drawn behind the head. */}
            <rect x="20.500" y="34" width="7" height="12" rx="2" fill={paint.body} />
            <path d="M7 58c0-8.500 7.500-13 17-13s17 4.500 17 13z" fill={paint.body} />
            <path d="M13 49.500q11-5.500 22 0" fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="1.200" strokeLinecap="round" />
            <circle cx="24" cy="52.500" r="2.300" fill="#fff" opacity="0.9" />
            <circle cx="24" cy="52.500" r="4.200" fill="#fff" opacity="0.14" />
          </>
        ) : null}

        {FACES[who](paint)}
      </svg>
    </span>
  );
}
