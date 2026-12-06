"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ExecutionIcon,
  HistoryIcon,
  LogsIcon,
  MarketplaceIcon,
  SettingsIcon,
  WorkspaceIcon,
} from "./icons";
import { useRun } from "./run-provider";

const LINKS = [
  { href: "/", label: "Workspace", icon: WorkspaceIcon },
  { href: "/marketplace", label: "Agent Marketplace", icon: MarketplaceIcon },
  { href: "/execution", label: "Execution Center", icon: ExecutionIcon },
  { href: "/logs", label: "Activity Logs", icon: LogsIcon },
  { href: "/history", label: "Task History", icon: HistoryIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-3" aria-label="NEWUS AI, go to workspace">
      <span className="bg-accent-gradient grid size-9 place-items-center rounded-xl shadow-lg shadow-iris/30">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 18V6l12 12V6" />
        </svg>
      </span>
      <span className="text-[0.95rem] font-semibold tracking-[0.14em] text-snow">
        NEWUS <span className="text-gradient">AI</span>
      </span>
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const { isRunning, provider } = useRun();
  const live = provider?.active.live ?? false;

  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-ink-900/60 px-4 py-6 backdrop-blur lg:flex">
      <div className="px-2">
        <Wordmark />
      </div>

      <nav aria-label="Main" className="mt-10 flex flex-1 flex-col gap-1">
        {LINKS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                active ? "bg-ink-800 text-snow" : "text-fog hover:bg-ink-800/60 hover:text-snow"
              }`}
            >
              {active ? <span className="bg-accent-gradient absolute inset-y-2 left-0 w-0.5 rounded-full" aria-hidden="true" /> : null}
              <Icon className={`size-[1.15rem] ${active ? "text-violet-300" : "text-fog group-hover:text-mist"}`} />
              <span className="font-medium">{label}</span>
              {href === "/execution" && isRunning ? (
                <span className="ml-auto size-2 rounded-full bg-aqua text-aqua animate-halo" aria-label="A task is running" />
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="rounded-xl border border-line bg-ink-850 p-3.5">
        <p className="flex items-center gap-2 text-xs font-medium text-snow">
          <span className={`size-1.5 rounded-full ${live ? "bg-emerald-400" : "bg-amber-300"}`} aria-hidden="true" />
          {live ? `Live AI · ${provider?.active.label}` : "Mock mode"}
        </p>
        <p className="mt-1.5 break-words text-xs leading-5 text-fog">
          {live
            ? `Planning and writing use ${provider?.active.model}. Data analysis is computed by code.`
            : "No API key in use. Writing is simulated; data analysis is real."}
        </p>
      </div>
    </aside>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  const { provider } = useRun();

  return (
    <div className="sticky top-0 z-20 border-b border-line bg-ink-950/90 backdrop-blur lg:hidden">
      <div className="flex items-center justify-between px-4 pt-4">
        <Wordmark />
        <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-fog">
          {provider?.active.live ? "Live AI" : "Mock mode"}
        </span>
      </div>
      <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-3 py-3">
        {LINKS.map(({ href, label }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm transition ${
                active ? "bg-ink-800 text-snow" : "text-fog hover:text-snow"
              }`}
            >
              {label.replace("Agent ", "").replace("Activity ", "").replace("Task ", "")}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
