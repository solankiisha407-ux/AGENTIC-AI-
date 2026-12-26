"use client";

import type { ProviderEntry } from "@/lib/llm";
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

const ROLE = {
  primary: { tone: "success", label: "In use" },
  backup: { tone: "active", label: "Backup" },
  off: { tone: "neutral", label: "Not set" },
} as const;

function ProviderRow({ entry }: { entry: ProviderEntry }) {
  // A key that is set but unused means mock mode was chosen on purpose.
  const role = entry.role === "off" && entry.hasKey ? { tone: "warn", label: "Key set, not used" } as const : ROLE[entry.role];
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-snow">
          {entry.label}
          {entry.model ? <span className="ml-2 font-mono text-xs font-normal text-fog">{entry.model}</span> : null}
        </p>
        <p className="mt-0.5 text-xs leading-5 text-fog">
          <code className="font-mono text-cyan-200">{entry.keyEnv}</code>
          {entry.hasKey ? null : (
            <>
              {" · "}
              <a href={entry.keysUrl} target="_blank" rel="noopener noreferrer" className="text-mist underline underline-offset-2 hover:text-snow">
                get a free key
              </a>
            </>
          )}
        </p>
        {entry.caution ? <p className="mt-1 max-w-xl text-xs leading-5 text-amber-200/80">{entry.caution}</p> : null}
      </div>
      <Badge tone={role.tone}>{role.label}</Badge>
    </li>
  );
}

export function SettingsScreen() {
  const { settings, updateSettings, history, clearHistory, isRunning, provider: status, providerError: statusError } = useRun();

  return (
    <>
      <PageHeader
        eyebrow="Settings"
        title="Configuration"
        description="How the platform runs on this machine. API keys are read from environment variables on the server and are never shown or sent to the browser."
      />

      <div className="space-y-6">
        <Panel>
          <PanelHeader title="AI providers" hint="Keys are set as environment variables on the server, never in the browser">
            {status ? (
              <Badge tone={status.active.live ? "success" : "warn"}>
                {status.active.live ? `Live · ${status.active.label}` : status.active.label}
              </Badge>
            ) : null}
          </PanelHeader>
          <div className="px-5 py-4">
            {status ? (
              <>
                <p className="text-sm leading-6 text-mist">{status.note}</p>
                <ul className="mt-3 divide-y divide-line/70">
                  {status.providers.map((entry) => (
                    <ProviderRow key={entry.id} entry={entry} />
                  ))}
                </ul>
                <p className="mt-3 text-xs leading-5 text-fog">
                  {status.active.live
                    ? "Set more than one key and the others act as backups: if the provider in use fails or is rate limited, the next one answers. If all fail, that step falls back to a template and is labelled Simulated."
                    : "Add any one free key as an environment variable and redeploy to switch to live mode. Add more than one and the extras become backups."}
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
          <PanelHeader title="Web search" hint="Lets Sage look up current information and cite its sources">
            {status ? <Badge tone={status.webSearch ? "success" : "neutral"}>{status.webSearch ? "On" : "Off"}</Badge> : null}
          </PanelHeader>
          <div className="px-5 py-4">
            <p className="text-sm leading-6 text-mist">
              {status?.webSearch
                ? "Questions about current things (prices, news, recent events) are searched on the web through Tavily, and the answer links to the pages it used."
                : "Without web search NEWUS cannot know today's prices or news. To switch it on, add a free Tavily key as an environment variable and redeploy."}
            </p>
            <p className="mt-2 text-xs leading-5 text-fog">
              <code className="font-mono text-cyan-200">TAVILY_API_KEY</code>
              {status?.webSearch ? null : (
                <>
                  {" · "}
                  <a href="https://app.tavily.com" target="_blank" rel="noopener noreferrer" className="text-mist underline underline-offset-2 hover:text-snow">
                    get a free key
                  </a>{" "}
                  (1,000 searches a month, no card)
                </>
              )}
            </p>
            <p className="mt-2 text-xs leading-5 text-amber-200/80">
              What you ask is sent to the search service, so don&apos;t put confidential details in a question that needs a web search.
            </p>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Voice and demonstration" hint="How the team talks, and options that help show how the orchestrator behaves" />
          <div className="divide-y divide-line/70">
            <Toggle
              label="Read answers aloud"
              description="NEWUS and each agent speak in their own voice as they work. Uses the voices built into your browser and device, so it is free and nothing is sent anywhere. You can also tap the speaker on any answer to hear just that one."
              checked={settings.voice}
              onChange={(next) => updateSettings({ voice: next })}
            />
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
          <PanelHeader title="Local data" hint="Chats, run history and these settings are stored in this browser only" />
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <p className="text-sm text-mist">
              {history.length} saved {history.length === 1 ? "run" : "runs"}
            </p>
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Delete all saved chats and runs from this browser? This cannot be undone.")) clearHistory();
              }}
              disabled={history.length === 0 || isRunning}
              className={buttonClasses.danger}
            >
              Clear chats and history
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
