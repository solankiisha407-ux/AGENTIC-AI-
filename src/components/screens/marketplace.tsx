"use client";

import { useRouter } from "next/navigation";
import { AGENTS } from "@/lib/agents/catalog";
import { AgentIcon, ArrowIcon } from "../icons";
import { useRun } from "../run-provider";
import { buttonClasses, OriginBadge, PageHeader, Panel } from "../ui";

export function MarketplaceScreen() {
  const router = useRouter();
  const { setDraft, provider } = useRun();
  const live = provider?.active.live ?? false;

  const trySample = (task: string) => {
    setDraft(task);
    router.push("/");
  };

  return (
    <>
      <PageHeader
        eyebrow="Agent Marketplace"
        title="Five specialists, each with its own tools"
        description="An agent can only call the tools listed on its card. The orchestrator enforces that, which keeps responsibilities separate."
      />

      <div className="grid gap-5 md:grid-cols-2">
        {AGENTS.map((agent) => (
          <Panel key={agent.id} as="article" className="flex flex-col p-6 transition hover:border-ink-700">
            <div className="flex items-start gap-4">
              <span
                className="grid size-11 shrink-0 place-items-center rounded-xl"
                style={{ color: agent.accent, backgroundColor: `color-mix(in srgb, ${agent.accent} 14%, transparent)` }}
              >
                <AgentIcon agentId={agent.id} />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-snow">{agent.name}</h2>
                <p className="mt-0.5 text-sm text-fog">{agent.role}</p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-6 text-mist">{agent.description}</p>

            <ul className="mt-4 flex flex-wrap gap-2" aria-label="Capabilities">
              {agent.capabilities.map((capability) => (
                <li key={capability} className="rounded-full border border-line px-2.5 py-0.5 text-xs text-mist">
                  {capability}
                </li>
              ))}
            </ul>

            <h3 className="mt-6 text-xs font-medium uppercase tracking-[0.14em] text-fog">Tools</h3>
            <ul className="mt-2 flex-1 divide-y divide-line/70">
              {agent.tools.map((tool) => (
                <li key={tool.name} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-cyan-200">{tool.name}</p>
                    <p className="mt-0.5 text-xs leading-5 text-fog">{tool.description}</p>
                  </div>
                  <OriginBadge origin={tool.kind === "computed" ? "computed" : live ? "ai" : "simulated"} />
                </li>
              ))}
            </ul>

            <button type="button" onClick={() => trySample(agent.sampleTask)} className={`${buttonClasses.secondary} mt-5 self-start`}>
              Try a sample task
              <ArrowIcon className="size-4" />
            </button>
          </Panel>
        ))}

        <Panel as="article" className="flex flex-col justify-center border-dashed p-6">
          <h2 className="text-base font-semibold text-snow">What the labels mean</h2>
          <dl className="mt-4 space-y-4 text-sm leading-6">
            <div className="flex items-start gap-3">
              <dt className="pt-0.5">
                <OriginBadge origin="computed" />
              </dt>
              <dd className="text-mist">The tool runs real code on the bundled sample data. The numbers are calculated, not written in advance.</dd>
            </div>
            <div className="flex items-start gap-3">
              <dt className="pt-0.5">
                <OriginBadge origin="ai" />
              </dt>
              <dd className="text-mist">The tool asks the connected AI model. The text is written by the model and should be checked like any AI output.</dd>
            </div>
            <div className="flex items-start gap-3">
              <dt className="pt-0.5">
                <OriginBadge origin="simulated" />
              </dt>
              <dd className="text-mist">No AI model is connected, or its call failed, so a template stands in for the model.</dd>
            </div>
          </dl>
        </Panel>
      </div>
    </>
  );
}
