"use client";

import { useEffect, useState } from "react";
import type { ProviderStatus } from "@/lib/llm";
import { useRun } from "../run-provider";
import { Badge, buttonClasses, PageHeader, Panel, PanelHeader } from "../ui";

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange(next: boolean): void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-6 px-5 py-4">
      <span>
        <span className="block text-sm font-medium text-snow">{label}</span>
        <span className="mt-1 block text-sm leading-6 text-fog">{description}</span>
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative mt-1 h-6 w-11 shrink-0 rounded-full bg-ink-700 transition peer-checked:bg-iris peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-electric after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5"
      />
    </label>
  );
}

function KeyRow({ name, present }: { name: string; present: boolean }) {
  return (
    <li className="flex items-center justify-between gap-4 py-2.5">
      <code className="font-mono text-xs text-cyan-200">{name}</code>
      <Badge tone={present ? "success" : "neutral"}>{present ? "Set on server" : "Not set"}</Badge>
    </li>
  );
}

export function SettingsScreen() {
  const { settings, updateSettings, history, clearHistory, isRunning } = useRun();
  const [status, setStatus] = useState<ProviderStatus | null>(null);
  const [statusError, setStatusError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/status")
      .then((response) => (response.ok ? (response.json() as Promise<ProviderStatus>) : Promise.reject()))
      .then((data) => {
        if (!cancelled) setStatus(data);
      })
      .catch(() => {
        if (!cancelled) setStatusError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="Configuration"
        description="How the platform runs on this machine. API keys are read from environment variables on the server and are never shown or sent to the browser."
      />

      <div className="space-y-6">
        <Panel>
          <PanelHeader title="AI provider" hint="Chosen with NEWUS_LLM_PROVIDER in .env.local">
            {status ? <Badge tone={status.active.live ? "success" : "warn"}>{status.active.label}</Badge> : null}
          </PanelHeader>
          <div className="px-5 py-4">
            {status ? (
              <>
                <p className="text-sm leading-6 text-mist">{status.note}</p>
                <ul className="mt-3 divide-y divide-line/70">
                  <KeyRow name="GROQ_API_KEY" present={status.keys.groq} />
                  <KeyRow name="OPENROUTER_API_KEY" present={status.keys.openrouter} />
                </ul>
                <p className="mt-3 text-xs leading-5 text-fog">
                  Live providers are planned for a later version. Until then every run uses the mock provider and makes no
                  external calls.
                </p>
              </>
            ) : statusError ? (
              <p className="text-sm text-rose-200">The provider status could not be loaded. Check that the dev server is running.</p>
            ) : (
              <p className="text-sm text-fog">Checking provider status…</p>
            )}
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Demonstration" hint="Options that help show how the orchestrator behaves" />
          <div className="divide-y divide-line/70">
            <Toggle
              label="Inject a tool failure"
              description="The first tool call of each run fails once, so you can watch the orchestrator retry the agent and recover."
              checked={settings.simulateFailure}
              onChange={(next) => updateSettings({ simulateFailure: next })}
            />
            <Toggle
              label="Fast pacing"
              description="Shortens the pauses between steps. The pauses exist only to make each step visible; the work itself takes milliseconds."
              checked={settings.pace === "fast"}
              onChange={(next) => updateSettings({ pace: next ? "fast" : "normal" })}
            />
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Local data" hint="Run history and these settings are stored in this browser only" />
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <p className="text-sm text-mist">
              {history.length} saved {history.length === 1 ? "run" : "runs"}
            </p>
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Delete all saved runs from this browser? This cannot be undone.")) clearHistory();
              }}
              disabled={history.length === 0 || isRunning}
              className={buttonClasses.danger}
            >
              Clear history
            </button>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Independence" hint="What this project does and does not connect to" />
          <ul className="space-y-2 px-5 py-4 text-sm leading-6 text-mist">
            <li>All datasets are fictional samples stored in the project folder.</li>
            <li>No database, cloud service or paid API is used.</li>
            <li>In mock mode the app makes no network requests beyond its own server.</li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
