"use client";

import { useCallback, useEffect, useState } from "react";
import type { LoginEntry, UserSummary } from "@/lib/auth/users";
import { formatDateTime } from "@/lib/orchestrator/view";
import { useAuth } from "../auth-provider";
import { Badge, buttonClasses, EmptyState, PageHeader, Panel, PanelHeader } from "../ui";

interface Overview {
  users: UserSummary[];
  logins: LoginEntry[];
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-ink-900/70 px-4 py-3.5">
      <p className="text-xs text-fog">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-snow">{value}</p>
    </div>
  );
}

/** "3 minutes ago", "2 days ago"; falls back to the date for anything older than a month. */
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

export function AdminScreen() {
  const { ready, enabled, user, adminConfigured } = useAuth();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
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
      setData({ users: body.users, logins: body.logins });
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

  return (
    <>
      {header}

      {error ? (
        <p role="alert" className="mb-5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          Refresh failed: {error} Showing the last data loaded.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
              <thead>
                <tr className="bg-ink-800/80 text-xs uppercase tracking-wider text-fog">
                  <th scope="col" className="px-5 py-2.5 font-semibold">Person</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Role</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Joined</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Last sign-in</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold">Sign-ins</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-semibold">Messages</th>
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
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-snow">{entry.messages}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel className="mt-6 overflow-hidden">
        <PanelHeader title="Recent sign-ins" hint="The last 100, newest first" />
        {data.logins.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-fog">No sign-ins recorded yet.</p>
        ) : (
          <ul className="divide-y divide-line/60">
            {data.logins.map((entry, index) => (
              <li key={`${entry.at}-${index}`} className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-5 py-2.5">
                <time className="w-36 shrink-0 font-mono text-xs tabular-nums text-fog">{formatDateTime(entry.at)}</time>
                <p className="min-w-0 flex-1 text-sm text-snow">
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
