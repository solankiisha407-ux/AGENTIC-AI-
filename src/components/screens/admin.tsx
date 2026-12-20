"use client";

import { useCallback, useEffect, useState } from "react";
import type { LoginEntry, UserSummary } from "@/lib/auth/users";
import { formatDateTime } from "@/lib/orchestrator/view";
import { useAuth } from "../auth-provider";
import { Badge, buttonClasses, EmptyState, PageHeader, Panel, PanelHeader } from "../ui";

interface Overview {
  users: UserSummary[];
  logins: LoginEntry[];
  blocked: string[];
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-ink-900/70 px-4 py-3.5">
      <p className="text-xs text-fog">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-snow">{value}</p>
    </div>
  );
}

/** "3 min ago", "2 days ago"; falls back to the date for anything older than a month. */
function ago(at: number | null, now: number): string {
  if (!at) return "Never";
  const minutes = Math.round((now - at) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.round(hours / 24);
  if (days <= 30) return `${days} ${days === 1 ? "day" : "days"} ago`;
  return formatDateTime(at);
}

const removeButton =
  "rounded-full border border-rose-400/40 px-3 py-1 text-xs font-medium text-rose-100 transition hover:bg-rose-400/15 disabled:cursor-not-allowed disabled:opacity-40";

export function AdminScreen() {
  const { ready, enabled, user, adminConfigured } = useAuth();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [working, setWorking] = useState<string | null>(null);
  const isAdmin = user?.role === "admin";

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/overview", { cache: "no-store" });
      const body = (await response.json().catch(() => null)) as (Overview & { error?: string }) | null;
      if (!response.ok || !body) {
        setError(body?.error ?? "The admin data could not be loaded.");
        return;
      }
      setError(null);
      setData({ users: body.users, logins: body.logins, blocked: body.blocked ?? [] });
      setLoadedAt(Date.now());
    } catch {
      setError("The server could not be reached.");
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    // Loading on arrival is the point of this effect; the request itself is asynchronous.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [isAdmin, load]);

  /** Removes an account or lets a removed email back in, then reloads the lists. */
  const act = async (action: "remove" | "allow", email: string, done: string) => {
    setWorking(email);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, email }),
      });
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) setError(body?.error ?? "That did not work. Try again.");
      else {
        setNotice(done);
        await load();
      }
    } catch {
      setError("The server could not be reached.");
    }
    setWorking(null);
  };

  const remove = (entry: UserSummary) => {
    const sure = window.confirm(
      `Remove ${entry.name} (${entry.email})?\n\nThey will be signed out straight away and this email will not be able to sign up again unless you allow it. Their sign-in history stays in the log.`,
    );
    if (sure) void act("remove", entry.email, `${entry.name} was removed and signed out.`);
  };

  const header = (
    <PageHeader
      eyebrow="Admin"
      title="Who is using NEWUS"
      description="Every account, when each person last signed in, and a running log of sign-ins. Only you can open this page."
    >
      {isAdmin ? (
        <button type="button" onClick={() => void load()} className={buttonClasses.secondary}>
          Refresh
        </button>
      ) : null}
    </PageHeader>
  );

  if (!ready) return header;

  if (!enabled) {
    return (
      <>
        {header}
        <EmptyState
          title="Accounts are not switched on"
          description="This site is open to everyone and keeps no record of visitors. To require sign-in and see who uses it, add the Upstash database variables and ADMIN_EMAIL, then redeploy. The README has the steps."
        />
      </>
    );
  }

  if (!isAdmin) {
    return (
      <>
        {header}
        <EmptyState
          title="This page is for the admin"
          description={
            adminConfigured
              ? "Your account does not have admin access."
              : "No admin has been set for this site yet. Whoever runs it needs to set ADMIN_EMAIL to their account's email and redeploy."
          }
          actionHref="/"
          actionLabel="Back to the workspace"
        />
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        {header}
        <p role="alert" className="rounded-2xl border border-rose-400/30 bg-rose-400/10 px-5 py-4 text-sm text-rose-100">
          {error}
        </p>
      </>
    );
  }

  if (!data) {
    return (
      <>
        {header}
        <p className="text-sm text-fog" role="status">
          Loading accounts…
        </p>
      </>
    );
  }

  const dayAgo = loadedAt - 86_400_000;
  const activeToday = data.users.filter((entry) => (entry.lastSeen ?? 0) > dayAgo).length;
  const signInsToday = data.logins.filter((entry) => entry.at > dayAgo).length;
  const messages = data.users.reduce((sum, entry) => sum + entry.messages, 0);
  // Admins and your own account cannot be removed from here.
  const removable = (entry: UserSummary) => entry.role !== "admin" && entry.email !== user?.email;

  return (
    <>
      {header}

      {error ? (
        <p role="alert" className="mb-5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="mb-5 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100">
          {notice}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Metric label="Accounts" value={String(data.users.length)} />
        <Metric label="Active in the last 24 hours" value={String(activeToday)} />
        <Metric label="Sign-ins in the last 24 hours" value={String(signInsToday)} />
        <Metric label="Messages sent, all time" value={messages.toLocaleString()} />
      </div>

      <Panel className="mt-6 overflow-hidden">
        <PanelHeader title="Accounts" hint="Newest first. Emails are as typed at sign-up and are not verified." />
        {data.users.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-fog">Nobody has created an account yet.</p>
        ) : (
          <>
            {/* Phones: one card per person. */}
            <ul className="divide-y divide-line/70 md:hidden">
              {data.users.map((entry) => (
                <li key={entry.id} className="px-4 py-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-snow">
                        {entry.name}
                        {entry.email === user?.email ? <span className="ml-2 text-xs font-normal text-fog">(you)</span> : null}
                      </p>
                      <p className="break-all text-xs text-fog">{entry.email}</p>
                    </div>
                    <Badge tone={entry.role === "admin" ? "active" : "neutral"}>{entry.role === "admin" ? "Admin" : "User"}</Badge>
                  </div>
                  <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                    <div>
                      <dt className="text-fog">Joined</dt>
                      <dd className="text-mist">{formatDateTime(entry.createdAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-fog">Last sign-in</dt>
                      <dd className="text-mist">{ago(entry.lastLogin, loadedAt)}</dd>
                    </div>
                    <div>
                      <dt className="text-fog">Sign-ins</dt>
                      <dd className="font-mono tabular-nums text-snow">{entry.logins}</dd>
                    </div>
                    <div>
                      <dt className="text-fog">Messages</dt>
                      <dd className="font-mono tabular-nums text-snow">{entry.messages}</dd>
                    </div>
                  </dl>
                  {removable(entry) ? (
                    <button type="button" onClick={() => remove(entry)} disabled={working !== null} className={`${removeButton} mt-3`}>
                      {working === entry.email ? "Removing…" : "Remove account"}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>

            {/* Larger screens: a table. */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="bg-ink-800/80 text-xs uppercase tracking-wider text-fog">
                    <th scope="col" className="px-5 py-2.5 font-semibold">Person</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Role</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Joined</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Last sign-in</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">Sign-ins</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">Messages</th>
                    <th scope="col" className="px-5 py-2.5 text-right font-semibold">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.users.map((entry) => (
                    <tr key={entry.id} className="border-t border-line/70">
                      <td className="px-5 py-3">
                        <p className="font-medium text-snow">
                          {entry.name}
                          {entry.email === user?.email ? <span className="ml-2 text-xs font-normal text-fog">(you)</span> : null}
                        </p>
                        <p className="break-all text-xs text-fog">{entry.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={entry.role === "admin" ? "active" : "neutral"}>{entry.role === "admin" ? "Admin" : "User"}</Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-mist">{formatDateTime(entry.createdAt)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-mist" title={entry.lastLogin ? formatDateTime(entry.lastLogin) : undefined}>
                        {ago(entry.lastLogin, loadedAt)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-snow">{entry.logins}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-snow">{entry.messages}</td>
                      <td className="px-5 py-3 text-right">
                        {removable(entry) ? (
                          <button type="button" onClick={() => remove(entry)} disabled={working !== null} className={removeButton}>
                            {working === entry.email ? "Removing…" : "Remove"}
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Panel>

      {data.blocked.length ? (
        <Panel className="mt-6 overflow-hidden">
          <PanelHeader title="Removed emails" hint="These cannot sign up again unless you allow them" />
          <ul className="divide-y divide-line/60">
            {data.blocked.map((email) => (
              <li key={email} className="flex flex-wrap items-center justify-between gap-3 px-5 py-2.5">
                <span className="min-w-0 break-all text-sm text-mist">{email}</span>
                <button
                  type="button"
                  onClick={() => void act("allow", email, `${email} can sign up again.`)}
                  disabled={working !== null}
                  className="rounded-full border border-line px-3 py-1 text-xs font-medium text-mist transition hover:border-electric/60 hover:text-snow disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {working === email ? "Allowing…" : "Allow again"}
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel className="mt-6 overflow-hidden">
        <PanelHeader title="Recent sign-ins" hint="The last 100, newest first" />
        {data.logins.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-fog">No sign-ins recorded yet.</p>
        ) : (
          <ul className="divide-y divide-line/60">
            {data.logins.map((entry, index) => (
              <li key={`${entry.at}-${index}`} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-4 py-2.5 sm:px-5">
                <time className="shrink-0 font-mono text-xs tabular-nums text-fog sm:w-36">{formatDateTime(entry.at)}</time>
                <p className="min-w-0 flex-1 basis-48 text-sm text-snow">
                  {entry.name} <span className="break-all text-fog">· {entry.email}</span>
                </p>
                <span className="text-xs text-fog">{entry.device}</span>
                {entry.kind === "signup" ? <Badge tone="success">New account</Badge> : null}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
