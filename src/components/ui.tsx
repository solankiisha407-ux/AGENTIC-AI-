import Link from "next/link";
import type { Origin, RunStatus } from "@/lib/orchestrator/types";
import { STATUS_LABEL, type Tone } from "@/lib/orchestrator/view";

export function Panel({
  children,
  className = "",
  as: Tag = "section",
}: {
  children: React.ReactNode;
  className?: string;
  as?: "section" | "div" | "article";
}) {
  return (
    <Tag className={`rounded-2xl border border-line bg-ink-900/70 backdrop-blur-sm ${className}`}>{children}</Tag>
  );
}

export function PanelHeader({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold tracking-wide text-snow">{title}</h2>
        {hint ? <p className="mt-0.5 text-xs text-fog">{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: React.ReactNode;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
      <div className="max-w-2xl">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-fog">{eyebrow}</p>
        <h1 className="mt-2 text-balance text-2xl font-semibold tracking-tight text-snow sm:text-4xl">{title}</h1>
        <p className="mt-3 text-pretty text-sm leading-6 text-mist">{description}</p>
      </div>
      {children}
    </header>
  );
}

const TONE_CLASSES: Record<Tone, string> = {
  neutral: "border-line bg-ink-800 text-mist",
  active: "border-electric/40 bg-electric/10 text-blue-200",
  success: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  warn: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  error: "border-rose-400/30 bg-rose-400/10 text-rose-200",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}

const STATUS_TONE: Record<RunStatus, Tone> = {
  running: "active",
  completed: "success",
  partial: "warn",
  failed: "error",
  cancelled: "neutral",
};

export function StatusBadge({ status }: { status: RunStatus }) {
  return <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>;
}

export const ORIGIN_TONE: Record<Origin, Tone> = { computed: "success", ai: "active", simulated: "warn" };

const ORIGIN_LABEL: Record<Origin, string> = { computed: "Computed", ai: "AI-generated", simulated: "Simulated" };

/** Marks whether content was computed by code, written by an AI model, or simulated with a template. */
export function OriginBadge({ origin }: { origin: Origin }) {
  return <Badge tone={ORIGIN_TONE[origin]}>{ORIGIN_LABEL[origin]}</Badge>;
}

export function EmptyState({
  title,
  description,
  actionHref,
  actionLabel,
}: {
  title: string;
  description: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-16 text-center">
      <p className="text-base font-medium text-snow">{title}</p>
      <p className="mt-2 max-w-md text-sm leading-6 text-fog">{description}</p>
      {actionHref && actionLabel ? (
        <Link
          href={actionHref}
          className="mt-6 rounded-full border border-line bg-ink-800 px-4 py-2 text-sm font-medium text-snow transition hover:border-electric/60 hover:bg-ink-700"
        >
          {actionLabel}
        </Link>
      ) : null}
    </div>
  );
}

export const buttonClasses = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-full bg-accent-gradient px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-iris/20 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100",
  secondary:
    "inline-flex items-center justify-center gap-2 rounded-full border border-line bg-ink-800 px-4 py-2 text-sm font-medium text-snow transition hover:border-electric/60 hover:bg-ink-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40",
  danger:
    "inline-flex items-center justify-center gap-2 rounded-full border border-rose-400/40 bg-rose-400/10 px-4 py-2 text-sm font-medium text-rose-100 transition hover:bg-rose-400/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40",
};
