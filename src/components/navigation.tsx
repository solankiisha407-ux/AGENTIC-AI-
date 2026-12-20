"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  ExecutionIcon,
  HistoryIcon,
  LogsIcon,
  MarketplaceIcon,
  SettingsIcon,
  WorkspaceIcon,
} from "./icons";

const ADMIN_LINK = { href: "/admin", label: "Admin", icon: AdminIcon };

function AdminIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M12 3l7 3v5.500c0 4.300-2.900 7.900-7 9.500-4.100-1.600-7-5.200-7-9.500V6z" />
      <path d="M9.300 12.200l1.900 1.900 3.600-3.900" />
    </svg>
  );
}
import { useAuth } from "./auth-provider";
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
  const router = useRouter();
  const { isRunning, provider, chats, activeChatId, newConversation, openChat, deleteChat } = useRun();
  const live = provider?.active.live ?? false;
  const { user, signOut } = useAuth();
  const links = user?.role === "admin" ? [...LINKS, ADMIN_LINK] : LINKS;

  const goToWorkspace = () => {
    if (pathname !== "/") router.push("/");
  };

  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-ink-900/60 px-4 py-6 backdrop-blur lg:flex">
      <div className="px-2">
        <Wordmark />
      </div>

      <nav aria-label="Main" className="mt-8 flex flex-col gap-1">
        {links.map(({ href, label, icon: Icon }) => {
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

      <div className="mt-6 flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between px-2">
          <h2 className="text-xs font-medium uppercase tracking-[0.16em] text-fog">Chats</h2>
          <button
            type="button"
            disabled={isRunning}
            onClick={() => {
              newConversation();
              goToWorkspace();
            }}
            className="rounded-full border border-line px-2.5 py-1 text-xs font-medium text-mist transition hover:border-iris/60 hover:text-snow disabled:cursor-not-allowed disabled:opacity-40"
          >
            + New chat
          </button>
        </div>

        {chats.length === 0 ? (
          <p className="mt-3 px-2 text-xs leading-5 text-fog">Your conversations are saved here, in this browser only.</p>
        ) : (
          <ul className="mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-1">
            {chats.map((chat) => {
              const open = chat.id === activeChatId && pathname === "/";
              return (
                <li key={chat.id} className={`group flex items-center rounded-lg transition ${open ? "bg-ink-800" : "hover:bg-ink-800/60"}`}>
                  <button
                    type="button"
                    disabled={isRunning}
                    aria-current={open ? "true" : undefined}
                    onClick={() => {
                      openChat(chat.id);
                      goToWorkspace();
                    }}
                    title={chat.title}
                    className={`min-w-0 flex-1 truncate px-3 py-2 text-left text-sm disabled:cursor-not-allowed ${open ? "text-snow" : "text-mist group-hover:text-snow"}`}
                  >
                    {chat.title}
                  </button>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => {
                      if (window.confirm(`Delete the chat “${chat.title}”? This cannot be undone.`)) deleteChat(chat.id);
                    }}
                    aria-label={`Delete chat: ${chat.title}`}
                    className="mr-1 grid size-7 shrink-0 place-items-center rounded-md text-fog opacity-0 transition hover:bg-ink-700 hover:text-rose-200 focus-visible:opacity-100 group-hover:opacity-100 disabled:cursor-not-allowed"
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {user ? (
        <div className="mt-4 flex items-center gap-3 rounded-xl border border-line bg-ink-850 px-3 py-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-iris/25 text-sm font-semibold uppercase text-violet-200" aria-hidden="true">
            {user.name.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-snow">{user.name}</p>
            <p className="truncate text-xs text-fog">{user.role === "admin" ? "Admin" : user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="shrink-0 rounded-full border border-line px-2.5 py-1 text-xs font-medium text-mist transition hover:border-rose-400/50 hover:text-snow"
          >
            Sign out
          </button>
        </div>
      ) : null}

      <div className="mt-3 rounded-xl border border-line bg-ink-850 p-3.5">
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

/**
 * Phones and small tablets: a slim top bar, with everything else in a menu that slides
 * in from the left (pages, saved chats, who is signed in).
 */
export function MobileNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { provider, chats, activeChatId, newConversation, openChat, deleteChat, isRunning } = useRun();
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const links = user?.role === "admin" ? [...LINKS, ADMIN_LINK] : LINKS;
  const live = provider?.active.live ?? false;

  const toWorkspace = () => {
    setOpen(false);
    if (pathname !== "/") router.push("/");
  };

  return (
    <div className="lg:hidden">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-ink-950/90 px-3 backdrop-blur">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open the menu"
          aria-expanded={open}
          className="grid size-10 place-items-center rounded-xl text-mist transition active:bg-ink-800"
        >
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <div className="min-w-0 flex-1">
          <Wordmark />
        </div>
        <button
          type="button"
          disabled={isRunning}
          onClick={() => {
            newConversation();
            toWorkspace();
          }}
          className="rounded-full border border-line px-3.5 py-2.5 text-xs font-medium text-mist transition active:bg-ink-800 disabled:opacity-40"
        >
          + New chat
        </button>
      </header>

      {open ? (
        <div
          className="fixed inset-0 z-40"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
        >
          <button type="button" aria-label="Close the menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div className="animate-drawer absolute inset-y-0 left-0 flex w-[86%] max-w-xs flex-col overflow-y-auto overscroll-contain border-r border-line bg-ink-900 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
            <div className="flex items-center justify-between">
              <Wordmark />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close the menu"
                autoFocus
                className="grid size-10 place-items-center rounded-xl text-mist active:bg-ink-800"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>

            <nav aria-label="Main" className="mt-5 flex flex-col gap-1">
              {links.map(({ href, label, icon: Icon }) => {
                const active = pathname === href;
                return (
                  <Link
                    key={href}
                    href={href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-xl px-3 py-3 text-[0.95rem] ${active ? "bg-ink-800 text-snow" : "text-mist active:bg-ink-800"}`}
                  >
                    <Icon className={`size-5 ${active ? "text-violet-300" : "text-fog"}`} />
                    <span className="font-medium">{label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="mt-5 flex-1">
              <h2 className="px-3 text-xs font-medium uppercase tracking-[0.16em] text-fog">Chats</h2>
              {chats.length === 0 ? (
                <p className="mt-2 px-3 text-xs leading-5 text-fog">Your conversations are saved here, on this device only.</p>
              ) : (
                <ul className="mt-2 space-y-0.5">
                  {chats.map((chat) => {
                    const current = chat.id === activeChatId && pathname === "/";
                    return (
                      <li key={chat.id} className={`flex items-center rounded-lg ${current ? "bg-ink-800" : ""}`}>
                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() => {
                            openChat(chat.id);
                            toWorkspace();
                          }}
                          className={`min-w-0 flex-1 truncate px-3 py-2.5 text-left text-sm ${current ? "text-snow" : "text-mist"}`}
                        >
                          {chat.title}
                        </button>
                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() => {
                            if (window.confirm(`Delete the chat “${chat.title}”? This cannot be undone.`)) deleteChat(chat.id);
                          }}
                          aria-label={`Delete chat: ${chat.title}`}
                          className="mr-1 grid size-9 shrink-0 place-items-center rounded-md text-fog active:bg-ink-700"
                        >
                          ×
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {user ? (
              <div className="mt-4 flex items-center gap-3 rounded-xl border border-line bg-ink-850 px-3 py-2.5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-iris/25 text-sm font-semibold uppercase text-violet-200" aria-hidden="true">
                  {user.name.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-snow">{user.name}</p>
                  <p className="truncate text-xs text-fog">{user.role === "admin" ? "Admin" : user.email}</p>
                </div>
                <button type="button" onClick={() => void signOut()} className="shrink-0 rounded-full border border-line px-3 py-1.5 text-xs font-medium text-mist">
                  Sign out
                </button>
              </div>
            ) : null}

            <p className="mt-3 flex items-center gap-2 px-1 text-xs text-fog">
              <span className={`size-1.5 rounded-full ${live ? "bg-emerald-400" : "bg-amber-300"}`} aria-hidden="true" />
              {live ? `Live AI · ${provider?.active.label}` : "Mock mode"}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
