import { useId } from "react";
import type { AgentId } from "@/lib/orchestrator/types";

/**
 * Original character art for NEWUS and the five agents, drawn in SVG. Each is a
 * friendly robot in the agent's own colour, with one feature that hints at its job:
 * Sage's glasses, Digit's bar chart, Pitch's signal waves, Quill's feather, Atlas's bow tie.
 *
 * A character can be shown three ways (head, portrait, full body) and with four
 * expressions (neutral, thinking, happy, worried).
 */

export type CharacterId = AgentId | "newus";
export type Expression = "neutral" | "thinking" | "happy" | "worried";
export type Pose = "head" | "portrait" | "full";

const INK = "#0b1020";
const BLUSH = "#ff9ecb";

/** Paint servers shared by a character: shaded head, shaded body. */
interface Paint {
  head: string;
  body: string;
}

/* ------------------------------------------------------------------ */
/* Heads: the shape and the accessories, without eyes or mouth         */
/* ------------------------------------------------------------------ */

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

const HEADS: Record<CharacterId, (paint: Paint) => React.ReactNode> = {
  // NEWUS, the team lead: gradient head with a headset and microphone.
  newus: ({ head }) => (
    <>
      <rect x="10" y="12" width="28" height="26" rx="9.5" fill={head} />
      <Shine cx={18} cy={16.5} />
      <path d="M9 25a15 15 0 0 1 30 0" fill="none" stroke="#fff" strokeOpacity="0.9" strokeWidth="1.9" strokeLinecap="round" />
      <rect x="6.3" y="22.5" width="4.8" height="8.6" rx="2.4" fill="#fff" />
      <rect x="36.9" y="22.5" width="4.8" height="8.6" rx="2.4" fill="#fff" />
      <path d="M8.7 31q0.3 5.5 7 5.8" fill="none" stroke="#fff" strokeOpacity="0.9" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="16.3" cy="36.8" r="1.5" fill="#fff" />
      <Cheeks y={29.5} left={14.8} right={33.2} />
    </>
  ),

  // Sage, research: round head, big round glasses, a glowing idea on the antenna.
  research: ({ head }) => (
    <>
      <path d="M24 13.5V8.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="24" cy="6.8" r="2.6" fill="#fde68a" />
      <circle cx="24" cy="6.8" r="4.4" fill="#fde68a" opacity="0.25" />
      <circle cx="24" cy="26" r="13" fill={head} />
      <Shine cx={18} cy={17.5} />
      <circle cx="18.5" cy="25" r="5.3" fill={INK} stroke="#fff" strokeWidth="1.6" />
      <circle cx="29.5" cy="25" r="5.3" fill={INK} stroke="#fff" strokeWidth="1.6" />
      <path d="M23.5 24.3h1" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <Cheeks y={32} left={14.2} right={33.8} />
    </>
  ),

  // Digit, data analyst: square head, a glowing visor, and a bar chart on top.
  analyst: ({ head }) => (
    <>
      <rect x="17" y="9" width="3.4" height="6" rx="1.2" fill="#93c5fd" />
      <rect x="22.3" y="5" width="3.4" height="10" rx="1.2" fill="#a5f3fc" />
      <rect x="27.6" y="10.5" width="3.4" height="4.5" rx="1.2" fill="#93c5fd" />
      <rect x="11" y="14" width="26" height="24" rx="7.5" fill={head} />
      <Shine cx={18} cy={17.8} />
      <rect x="8.7" y="23" width="2.8" height="6" rx="1.4" fill="currentColor" />
      <rect x="36.5" y="23" width="2.8" height="6" rx="1.4" fill="currentColor" />
      <rect x="14" y="20.5" width="20" height="9.5" rx="4.7" fill={INK} />
    </>
  ),

  // Pitch, marketing: an antenna sending out signal waves.
  marketing: ({ head }) => (
    <>
      <path d="M24 15.5v-5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <circle cx="24" cy="9" r="2.4" fill="#fff" />
      <path d="M29.5 5.5q3.4 3.5 0 7M33 2.800q6 6.200 0 12.400" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M18.5 5.5q-3.4 3.5 0 7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" opacity="0.6" />
      <rect x="11.5" y="15" width="25" height="23.5" rx="11.5" fill={head} />
      <Shine cx={18.5} cy={19} />
      <Cheeks y={30.3} left={14.6} right={33.4} />
    </>
  ),

  // Quill, writer: oval head with a feather pen tucked behind the ear.
  writer: ({ head }) => (
    <>
      <path d="M39 3.5c-8 1.5-11.5 8.5-11 16.5 6.5-2.5 10.5-8 11-16.5z" fill="#fff" />
      <path d="M39 3.5c-8 1.5-11.5 8.5-11 16.5" fill="none" stroke="currentColor" strokeWidth="0.9" opacity="0.6" />
      <path d="M37.3 6.5l-9.300 14" stroke={INK} strokeOpacity="0.4" strokeWidth="1" strokeLinecap="round" />
      <ellipse cx="23" cy="27" rx="12.3" ry="12.8" fill={head} />
      <Shine cx={17.5} cy={18.5} />
      <Cheeks y={31.2} left={14.2} right={31.8} />
    </>
  ),

  // Atlas, report generator: tidy square head, a tick on the forehead, a bow tie.
  report: ({ head }) => (
    <>
      <rect x="12" y="10" width="24" height="23.5" rx="7" fill={head} />
      <Shine cx={18} cy={13.8} rx={5} ry={2} />
      <rect x="9.7" y="18.5" width="2.8" height="6.5" rx="1.4" fill="currentColor" />
      <rect x="35.5" y="18.5" width="2.8" height="6.5" rx="1.4" fill="currentColor" />
      <circle cx="24" cy="15.3" r="3.2" fill="#fff" opacity="0.92" />
      <path d="M22.4 15.3l1.2 1.2 2.200-2.400" fill="none" stroke={INK} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24 38.5l-7-3.700v7.400zM24 38.5l7-3.700v7.400z" fill="#fff" />
      <circle cx="24" cy="38.5" r="2.1" fill="currentColor" stroke="#fff" strokeWidth="1" />
    </>
  ),
};

/* ------------------------------------------------------------------ */
/* Faces: eyes, brows and mouth, which change with the expression      */
/* ------------------------------------------------------------------ */

interface FaceSpec {
  /** Eye centres and radius. */
  lx: number;
  rx: number;
  y: number;
  r: number;
  /** Eye fill; "glow" eyes (Digit's visor) have no pupil. */
  eye: string;
  pupil: number;
  /** Colour of closed-eye arcs and brows. */
  line: string;
  /** Mouth centre, width and colour. */
  mx: number;
  my: number;
  mw: number;
  mouth: string;
  /** Brows sit this far above the eye centre. */
  brow: number;
}

const FACE: Record<CharacterId, FaceSpec> = {
  newus: { lx: 19, rx: 29, y: 24.3, r: 3.3, eye: "#fff", pupil: 1.6, line: "#fff", mx: 24, my: 31, mw: 8, mouth: "#fff", brow: 5.4 },
  research: { lx: 18.8, rx: 29.8, y: 25.3, r: 2.3, eye: "#fff", pupil: 1.05, line: "#fff", mx: 24, my: 34.2, mw: 6.4, mouth: INK, brow: 8 },
  analyst: { lx: 20, rx: 28, y: 25.2, r: 2.2, eye: "#67e8f9", pupil: 0, line: "#67e8f9", mx: 24, my: 33.8, mw: 7, mouth: INK, brow: 7 },
  marketing: { lx: 19.3, rx: 28.7, y: 24.5, r: 3.5, eye: "#fff", pupil: 1.7, line: INK, mx: 24, my: 31, mw: 9, mouth: INK, brow: 5.6 },
  writer: { lx: 18.3, rx: 27.7, y: 25.8, r: 2.9, eye: "#fff", pupil: 1.4, line: INK, mx: 23, my: 33.2, mw: 6.4, mouth: INK, brow: 5 },
  report: { lx: 19.3, rx: 28.7, y: 23, r: 2.9, eye: "#fff", pupil: 1.4, line: INK, mx: 24, my: 28.9, mw: 7.4, mouth: INK, brow: 0 },
};

function Face({ who, expression }: { who: CharacterId; expression: Expression }) {
  const f = FACE[who];
  const eyes = [f.lx, f.rx];

  // Where the pupils look, and how big they are.
  const look = expression === "thinking" ? { dx: -0.95, dy: -1.05 } : expression === "worried" ? { dx: 0, dy: 0.5 } : { dx: 0.5, dy: 0.4 };
  const pupil = expression === "worried" ? f.pupil * 0.72 : f.pupil;

  return (
    <>
      <g className="avatar-eyes">
        {expression === "happy"
          ? // Closed, smiling eyes.
            eyes.map((x) => (
              <path
                key={x}
                d={`M${x - f.r * 0.85} ${f.y + f.r * 0.3}q${f.r * 0.85} ${-f.r * 1.25} ${f.r * 1.7} 0`}
                fill="none"
                stroke={f.line}
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            ))
          : eyes.map((x) => (
              <g key={x}>
                <circle cx={x + (f.pupil ? 0 : look.dx * 0.6)} cy={f.y + (f.pupil ? 0 : look.dy * 0.6)} r={expression === "worried" && !f.pupil ? f.r * 0.75 : f.r} fill={f.eye} />
                {f.pupil ? (
                  <>
                    <circle cx={x + look.dx} cy={f.y + look.dy} r={pupil} fill={INK} />
                    <circle cx={x + look.dx + pupil * 0.4} cy={f.y + look.dy - pupil * 0.45} r={pupil * 0.34} fill="#fff" />
                  </>
                ) : (
                  <circle cx={x + 0.6} cy={f.y - 0.6} r="0.65" fill="#fff" />
                )}
              </g>
            ))}
      </g>

      {/* Brows only appear when there is something to say with them. */}
      {f.brow && expression === "thinking" ? (
        <path
          d={`M${f.lx - 2.6} ${f.y - f.brow - 1.1}h5.2M${f.rx - 2.6} ${f.y - f.brow + 0.5}l5.2 -0.9`}
          fill="none"
          stroke={who === "newus" ? "#fff" : INK}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      ) : null}
      {f.brow && expression === "worried" ? (
        <path
          d={`M${f.lx - 2.6} ${f.y - f.brow + 0.9}l5.2 -1.9M${f.rx + 2.6} ${f.y - f.brow + 0.9}l-5.2 -1.9`}
          fill="none"
          stroke={who === "newus" ? "#fff" : INK}
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      ) : null}

      {/* Mouth */}
      {expression === "happy" ? (
        <path d={`M${f.mx - f.mw / 2 - 0.5} ${f.my - 0.7}q${f.mw / 2 + 0.5} ${f.mw * 0.82} ${f.mw + 1} 0z`} fill={f.mouth} />
      ) : expression === "thinking" ? (
        <circle cx={f.mx + 1.6} cy={f.my + 0.5} r="1.35" fill="none" stroke={f.mouth} strokeWidth="1.5" />
      ) : expression === "worried" ? (
        <path d={`M${f.mx - f.mw / 2} ${f.my + 1.7}q${f.mw / 2} ${-f.mw * 0.36} ${f.mw} 0`} fill="none" stroke={f.mouth} strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <path d={`M${f.mx - f.mw / 2} ${f.my}q${f.mw / 2} ${f.mw * 0.36} ${f.mw} 0`} fill="none" stroke={f.mouth} strokeWidth="1.8" strokeLinecap="round" />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Bodies                                                              */
/* ------------------------------------------------------------------ */

/** Head and shoulders, drawn behind the head. Coordinates share the head's 48-wide space. */
function Shoulders({ body }: Paint) {
  return (
    <>
      <rect x="20.5" y="34" width="7" height="12" rx="2" fill={body} />
      <path d="M7 58c0-8.500 7.500-13 17-13s17 4.500 17 13z" fill={body} />
      <path d="M13 49.5q11-5.500 22 0" fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="24" cy="52.5" r="2.3" fill="#fff" opacity="0.9" />
      <circle cx="24" cy="52.5" r="4.2" fill="#fff" opacity="0.14" />
    </>
  );
}

const ARM = { fill: "none", strokeWidth: 5, strokeLinecap: "round" as const };

/**
 * What each character holds or does, in the 64 × 88 full-body space.
 * Drawn after the torso, so props sit in front of the body.
 */
const POSES: Record<CharacterId, (paint: Paint) => React.ReactNode> = {
  // NEWUS waves hello.
  newus: ({ body, head }) => (
    <>
      <path d="M21.5 50q-8 5-7 13" stroke={body} {...ARM} />
      <circle cx="14.5" cy="64" r="3.300" fill={head} />
      <path d="M42.5 50q9-3 10.500-14" stroke={body} {...ARM} />
      <circle cx="53.200" cy="34.500" r="3.600" fill={head} />
      <path d="M57.500 30.500q2 2 1.200 4.800M59.800 27.800q3.400 3.700 1.800 8.800" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.200" strokeLinecap="round" />
    </>
  ),

  // Sage holds up a magnifying glass.
  research: ({ body, head }) => (
    <>
      <path d="M21.500 50q-8 5-7 13" stroke={body} {...ARM} />
      <circle cx="14.500" cy="64" r="3.300" fill={head} />
      <path d="M42.500 50q7 1 8-6" stroke={body} {...ARM} />
      <path d="M51 44l2.800-4.800" stroke="#e2e8f0" strokeWidth="2.200" strokeLinecap="round" />
      <circle cx="56.300" cy="34.800" r="5.400" fill="#fff" fillOpacity="0.16" stroke="#fff" strokeWidth="1.900" />
      <path d="M53.500 33q1.300-2.200 3.800-2" fill="none" stroke="#fff" strokeOpacity="0.8" strokeWidth="1" strokeLinecap="round" />
      <circle cx="50.800" cy="44.300" r="3.200" fill={head} />
    </>
  ),

  // Digit shows a chart on a tablet.
  analyst: ({ body, head }) => (
    <>
      <path d="M21.500 50q-8 5-7 13" stroke={body} {...ARM} />
      <circle cx="14.500" cy="64" r="3.300" fill={head} />
      <path d="M42.500 50q5 3 6 7" stroke={body} {...ARM} />
      <rect x="43.500" y="45.500" width="16.500" height="13" rx="2.400" fill={INK} stroke="currentColor" strokeWidth="1.300" />
      <rect x="46.300" y="52.500" width="2.600" height="3.800" rx="0.600" fill="#93c5fd" />
      <rect x="50.300" y="49.800" width="2.600" height="6.500" rx="0.600" fill="#67e8f9" />
      <rect x="54.300" y="47.800" width="2.600" height="8.500" rx="0.600" fill="#a5f3fc" />
      <circle cx="48.500" cy="58.800" r="3.200" fill={head} />
    </>
  ),

  // Pitch calls it out through a megaphone.
  marketing: ({ body, head }) => (
    <>
      <path d="M21.500 50q-9 3-4.500 10.500" stroke={body} {...ARM} />
      <circle cx="17.500" cy="61.500" r="3.300" fill={head} />
      <path d="M42.500 50q7-1 8-8" stroke={body} {...ARM} />
      <path d="M48.500 38.500l11-5.500v13.500l-11-4.500z" fill="#fff" />
      <rect x="46.300" y="37.800" width="3.200" height="5.600" rx="1.300" fill="currentColor" />
      <path d="M61.800 36.500q2 3.200 0 6.400" fill="none" stroke="currentColor" strokeWidth="1.400" strokeLinecap="round" />
      <circle cx="50.300" cy="43.300" r="3.200" fill={head} />
    </>
  ),

  // Quill writes in a notebook.
  writer: ({ body, head }) => (
    <>
      <path d="M21.500 50q-5 2-4.500 7" stroke={body} {...ARM} />
      <rect x="6" y="52" width="13.500" height="16.500" rx="1.800" fill="#fff" />
      <path d="M8.500 56.500h8.500M8.500 59.800h8.500M8.500 63.100h5.500" stroke={INK} strokeOpacity="0.4" strokeWidth="1" strokeLinecap="round" />
      <circle cx="16.800" cy="58" r="3.200" fill={head} />
      <path d="M42.500 50q7 4 3 11" stroke={body} {...ARM} />
      <path d="M45 62.500l-5 6" stroke="#fff" strokeWidth="1.700" strokeLinecap="round" />
      <circle cx="45.300" cy="61.800" r="3.200" fill={head} />
    </>
  ),

  // Atlas carries a clipboard with everything ticked off.
  report: ({ body, head }) => (
    <>
      <path d="M21.500 50q-8 5-7 13" stroke={body} {...ARM} />
      <circle cx="14.500" cy="64" r="3.300" fill={head} />
      <path d="M42.500 50q5 3 5.500 8" stroke={body} {...ARM} />
      <rect x="43.500" y="46" width="14.500" height="18.500" rx="2.200" fill="#fff" />
      <rect x="47.800" y="44.300" width="6" height="3.600" rx="1.300" fill="currentColor" />
      <path d="M46.300 52.300l1.300 1.300 2.200-2.400M46.300 57.300l1.300 1.300 2.200-2.400" fill="none" stroke="#10b981" strokeWidth="1.300" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M51.800 52.800h3.800M51.800 57.800h3.800" stroke={INK} strokeOpacity="0.4" strokeWidth="1" strokeLinecap="round" />
      <circle cx="47.800" cy="59" r="3.200" fill={head} />
    </>
  ),
};

function FullBody({ who, paint }: { who: CharacterId; paint: Paint }) {
  return (
    <>
      <ellipse cx="32" cy="84.500" rx="17" ry="2.600" fill="#000" opacity="0.28" />
      {/* Legs and feet */}
      <rect x="24.500" y="68" width="6" height="12" rx="3" fill={paint.body} />
      <rect x="33.500" y="68" width="6" height="12" rx="3" fill={paint.body} />
      <ellipse cx="26.500" cy="81.500" rx="5.800" ry="3.100" fill={paint.head} />
      <ellipse cx="37.500" cy="81.500" rx="5.800" ry="3.100" fill={paint.head} />
      {/* Neck and torso */}
      <rect x="28.500" y="36" width="7" height="12" rx="2" fill={paint.body} />
      <rect x="19.500" y="45.500" width="25" height="26" rx="10" fill={paint.body} />
      <path d="M23.500 51q8.500-4 17 0" fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="1.200" strokeLinecap="round" />
      <circle cx="32" cy="57" r="2.500" fill="#fff" opacity="0.9" />
      <circle cx="32" cy="57" r="4.600" fill="#fff" opacity="0.14" />
      <rect x="26.500" y="63" width="11" height="3" rx="1.500" fill="#fff" opacity="0.16" />
      {POSES[who](paint)}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* The component                                                       */
/* ------------------------------------------------------------------ */

const VIEW_BOX: Record<Pose, string> = { head: "0 0 48 48", portrait: "0 0 48 58", full: "0 0 64 88" };

/**
 * A character.
 * - `pose="head"` (default): the head on a tinted tile, for chat bubbles and lists.
 * - `pose="portrait"`: head and shoulders on a glowing backdrop.
 * - `pose="full"`: the whole character, holding the tool of its trade.
 * `expression` changes the eyes, brows and mouth. `lively` makes the character bob.
 */
export function Avatar({
  who,
  color = "#8b5cf6",
  className = "size-9",
  lively = false,
  pose = "head",
  expression = "neutral",
}: {
  who: CharacterId;
  color?: string;
  className?: string;
  lively?: boolean;
  pose?: Pose;
  expression?: Expression;
}) {
  // Ids must be unique per avatar: a duplicate elsewhere on the page (for example in a
  // hidden panel) would leave this one unpainted.
  const id = useId();
  const headId = `${id}-head`;
  const bodyId = `${id}-body`;
  const paint: Paint = { head: `url(#${headId})`, body: `url(#${bodyId})` };
  const isLead = who === "newus";
  const showcase = pose !== "head";
  const base = isLead ? "#4f7dff" : color;

  const head = (
    <>
      {HEADS[who](paint)}
      <Face who={who} expression={expression} />
    </>
  );

  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden ${showcase ? "rounded-3xl border" : "rounded-xl"} ${
        lively ? "animate-bob" : ""
      } ${className}`}
      style={{
        color,
        borderColor: showcase ? `color-mix(in srgb, ${color} 45%, transparent)` : undefined,
        background: showcase
          ? `radial-gradient(circle at 50% 36%, color-mix(in srgb, ${color} 42%, transparent), color-mix(in srgb, ${color} 8%, transparent) 72%)`
          : `color-mix(in srgb, ${color} 18%, transparent)`,
        boxShadow: showcase ? `0 18px 50px -22px ${color}` : undefined,
      }}
      aria-hidden="true"
    >
      <svg viewBox={VIEW_BOX[pose]} className={pose === "head" ? "size-full p-[5%]" : pose === "portrait" ? "size-full pt-[6%]" : "size-full p-[4%]"}>
        <defs>
          <linearGradient id={headId} x1="0.15" y1="0" x2="0.85" y2="1">
            {isLead ? (
              <>
                <stop offset="0" stopColor="#a78bfa" />
                <stop offset="0.55" stopColor="#4f7dff" />
                <stop offset="1" stopColor="#22d3ee" />
              </>
            ) : (
              <>
                <stop offset="0" style={{ stopColor: `color-mix(in srgb, ${color} 62%, white)` }} />
                <stop offset="0.55" style={{ stopColor: color }} />
                <stop offset="1" style={{ stopColor: `color-mix(in srgb, ${color} 72%, #1e1b4b)` }} />
              </>
            )}
          </linearGradient>
          <linearGradient id={bodyId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: `color-mix(in srgb, ${base} 78%, #1e1b4b)` }} />
            <stop offset="1" style={{ stopColor: `color-mix(in srgb, ${base} 46%, #0b1020)` }} />
          </linearGradient>
        </defs>

        {pose === "full" ? (
          <>
            <FullBody who={who} paint={paint} />
            {/* The head keeps its own 48-wide drawing space, centred over the body. */}
            <g transform="translate(8 0)">{head}</g>
          </>
        ) : (
          <>
            {pose === "portrait" ? <Shoulders {...paint} /> : null}
            {head}
          </>
        )}
      </svg>
    </span>
  );
}
