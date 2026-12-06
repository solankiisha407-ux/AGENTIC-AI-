# NEWUS AI

A multi-agent AI workspace. You describe a task; an orchestrator works out which specialist agents are needed, hands each one a sub-task, watches their tool calls, recovers from failures and combines the results into one response.

This is an independent personal project. It uses only fictional sample data and free, open-source tools. It needs no API key, no database and no cloud account to run.

## What works today (version 1, mock mode)

| Part | Status |
| --- | --- |
| Orchestrator: plan, delegate, collect, retry, combine | Real |
| Streaming of every step to the browser | Real |
| Data Analyst Agent: CSV loading, statistics, trend detection | Real, computed on `src/data/sales.csv` |
| Marketing Agent: CTR, conversion rate, CPA, ROAS, ranking | Real, computed on `src/data/campaigns.csv` |
| Report Generator Agent: collecting and assembling outputs | Real |
| Research Agent: lookup | Real keyword search, but over a small offline notes file, not the web |
| Research summaries and Content Writer drafts | **Simulated** with templates until an AI provider is connected |
| Task planning | **Simulated** with keyword rules; a model will replace it later |

The interface labels every tool and every output as **Computed** or **Simulated**, so it is always clear which is which.

## Run it locally

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000 and try one of the suggested tasks.

Other commands:

```bash
npm run lint    # check code style
npm run build   # production build
npm start       # serve the production build
```

### Things to try

1. **"Analyse the sales data, evaluate marketing campaign performance and create a full report"** uses three agents.
2. **Settings → Inject a tool failure**, then run any task: the first tool call fails, and the orchestrator retries the agent.
3. **Execution Center** shows each agent's instruction, tool calls and output for the run.
4. **Task History → Open** reloads a past run from the browser's local storage.

## How it is built

```
Browser ── POST /api/run { task } ──▶ Orchestrator
                                        1. plan      choose agents (planner.ts)
                                        2. delegate  give each agent a sub-task
                                        3. recover   retry once, then continue without it
                                        4. combine   one final response
                                          │
                                          ▼
                                       Agents ──▶ Tools ──▶ sample CSV / JSON
                                          │
                                          ▼
                                    LLM provider interface (mock today)
```

The server streams one JSON event per line (plan created, agent started, tool called, tool result, and so on). The browser turns that event list into the relay track, timeline and execution views.

### Folder structure

```
src/
├─ app/                     pages and API routes
│  ├─ page.tsx              Workspace
│  ├─ marketplace/ execution/ logs/ history/ settings/
│  └─ api/
│     ├─ run/route.ts       starts a run and streams its events
│     └─ status/route.ts    reports the active provider (never the keys)
├─ components/              shell, shared panels, one screen per page
├─ lib/
│  ├─ orchestrator/         types, planner, run loop, view helpers
│  ├─ agents/               catalog (metadata) and one file per agent
│  ├─ tools/                the functions agents call
│  ├─ llm/                  provider interface and the mock provider
│  └─ store/                localStorage store for history and settings
└─ data/                    fictional sales, campaigns and notes
```

### Design decisions

- **Hand-written orchestrator, not a framework.** The loop is about 150 lines in `src/lib/orchestrator/run.ts`. It is easy to read and explain, and it runs in a single serverless function. LangGraph remains an option if branching or parallel graphs are needed later.
- **Agents own their tools.** `src/lib/agents/catalog.ts` lists each agent's tools, and the orchestrator refuses any call outside that list.
- **Agents pass structured results.** Each agent returns a title, a Markdown body and a list of highlights. Later agents build on the highlights instead of re-reading free text.
- **One seam for AI providers.** Agents only use the `LLMProvider` interface in `src/lib/llm/types.ts`. Adding Groq or OpenRouter means writing one implementation and returning it from `getProvider()`.
- **No database.** Run history and settings stay in the browser's local storage.

## Environment variables

Mock mode needs none. For later versions, copy `.env.example` to `.env.local`:

| Variable | Purpose |
| --- | --- |
| `NEWUS_LLM_PROVIDER` | `mock` (default). `groq` and `openrouter` are planned. |
| `GROQ_API_KEY` | Free-tier Groq key, for a later version. |
| `OPENROUTER_API_KEY` | Free-tier OpenRouter key, for a later version. |

Keys are read on the server only. They are never given a `NEXT_PUBLIC_` prefix, never sent to the browser and never committed: `.env*` files are ignored by git, except `.env.example`.

## Deploying to Vercel

Nothing is deployed by this repository on its own. When you are ready:

1. Push the repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository. The defaults for Next.js are correct.
3. Leave environment variables empty for mock mode, or add the ones above under **Settings → Environment Variables**.
4. Deploy.

The sample CSV files are bundled with the API route through `outputFileTracingIncludes` in `next.config.ts`.

## Roadmap

- Connect a free-tier AI provider (Groq or OpenRouter) for planning, research summaries and writing.
- Upload your own CSV or Excel file for the Data Analyst Agent.
- Run independent agents in parallel.
- Export reports as Markdown or PDF.

## Sample data

Everything in `src/data/` is invented for this project: a fictional retailer's monthly sales, eight fictional marketing campaigns and a short set of general-knowledge notes. None of it comes from a real company.
