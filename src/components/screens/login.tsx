"use client";

import { reloadTo } from "@/lib/navigate";
import { useState } from "react";
import { AGENTS } from "@/lib/agents/catalog";
import { Avatar } from "../characters";
import { buttonClasses } from "../ui";

type Mode = "signin" | "signup";

const inputClasses =
  "mt-1.5 block w-full rounded-xl border border-line bg-ink-850 px-3.5 py-3 text-base text-snow outline-none sm:py-2.5 sm:text-sm transition placeholder:text-fog/60 focus:border-electric/60";

export function LoginScreen() {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(mode === "signin" ? "/api/auth/login" : "/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "signin" ? { email, password } : { name, email, password }),
      });
      if (response.ok) {
        // A full page load, so saved chats and settings load for this person.
        reloadTo("/");
        return;
      }
      const problem = (await response.json().catch(() => null)) as { error?: string } | null;
      setError(problem?.error ?? "Something went wrong. Try again.");
    } catch {
      setError("The server could not be reached. Check your connection and try again.");
    }
    setBusy(false);
  };

  const tab = (value: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === value}
      onClick={() => {
        setMode(value);
        setError(null);
      }}
      className={`flex-1 rounded-full px-4 py-2 text-sm font-medium transition ${
        mode === value ? "bg-ink-700 text-snow" : "text-fog hover:text-snow"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-3rem)] w-full max-w-md flex-col justify-center sm:min-h-[calc(100dvh-5rem)]">
      <div className="flex flex-col items-center text-center">
        <Avatar who="newus" pose="portrait" expression="happy" lively className="h-32 w-28" />
        <h1 className="mt-5 text-3xl font-semibold tracking-tight text-snow">
          NEWUS <span className="text-gradient">AI</span>
        </h1>
        <p className="mt-2 text-sm leading-6 text-mist">A team of AI agents, led by NEWUS. Sign in to start a conversation.</p>
        <div className="mt-4 flex items-center justify-center gap-1.5" aria-hidden="true">
          {AGENTS.map((agent) => (
            <Avatar key={agent.id} who={agent.id} color={agent.accent} className="size-9" />
          ))}
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-line bg-ink-900/70 p-4 backdrop-blur-sm sm:mt-8 sm:p-6">
        <div role="tablist" aria-label="Sign in or create an account" className="flex rounded-full border border-line bg-ink-850 p-0.5">
          {tab("signin", "Sign in")}
          {tab("signup", "Create account")}
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          {mode === "signup" ? (
            <label className="block text-sm text-mist">
              Your name
              <input
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                minLength={2}
                maxLength={60}
                autoComplete="name"
                className={inputClasses}
              />
            </label>
          ) : null}

          <label className="block text-sm text-mist">
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              maxLength={120}
              autoComplete="email"
              className={inputClasses}
            />
          </label>

          <label className="block text-sm text-mist">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={mode === "signup" ? 8 : undefined}
              maxLength={200}
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              className={inputClasses}
            />
            {mode === "signup" ? <span className="mt-1.5 block text-xs text-fog">At least 8 characters.</span> : null}
          </label>

          {error ? (
            <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-3.5 py-2.5 text-sm leading-6 text-rose-100">
              {error}
            </p>
          ) : null}

          <button type="submit" disabled={busy} className={`${buttonClasses.primary} w-full`}>
            {busy ? "One moment…" : mode === "signin" ? "Sign in" : "Create account"}
          </button>
        </form>

        {mode === "signup" ? (
          <p className="mt-4 text-xs leading-5 text-fog">
            Your name, email and the times you sign in are stored and can be seen by the person who runs this site. Your
            password is stored only as a scrambled hash, and your conversations stay in your own browser.
          </p>
        ) : null}
      </div>
    </div>
  );
}
