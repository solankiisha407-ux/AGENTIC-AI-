# NEWUS AI

A multi-agent AI workspace. You describe a task; an orchestrator works out which specialist agents are needed, hands each one a sub-task, watches their tool calls, recovers from failures and combines the results into one response.

This is an independent personal project. It uses only fictional sample data and free, open-source tools. It runs with no API key at all (mock mode), and switches to a real AI model when a free Groq or OpenRouter key is added (live mode).

## What is real and what is simulated

| Part | Mock mode (no key) | Live mode (free key) |
| --- | --- | --- |
| Orchestration: delegate, collect, retry, combine | Real | Real |
| Streaming of every step to the browser | Real | Real |
| Task planning (which agents to use) | Keyword rules | **AI model** |
| Data Analyst Agent: statistics and trends | Computed on `src/data/sales.csv` | Same, computed by code |
| Marketing Agent: CTR, conversion rate, CPA, ROAS | Computed on `src/data/campaigns.csv` | Same, computed by code |
| Research Agent | Keyword search over offline notes; template summary | **AI model** condenses the notes, or answers from its own knowledge when no note matches |
| Content Writer Agent | Template | **AI model** writes from the other agents' findings |
| Report Generator Agent | Assembled by code | Assembled by code |

Numbers are always calculated by code, never by the model. The interface labels every tool and output as **Computed**, **AI-generated** or **Simulated**.

If a model call fails (rate limit, timeout, bad key), that step falls back to its template, is labelled **Simulated**, and the run still finishes.

## The team

Each agent is a character with a name, a face and a personality, and a task plays out as a team conversation: NEWUS hands the work out by name, each agent joins the chat with its own bubble and reports its findings, and NEWUS gives the combined answer.

| Character | Role | Personality |
| --- | --- | --- |
| **NEWUS** | Team lead (orchestrator) | Talks to you, decides who is needed |
| **Sage** | Research Agent | Curious and thorough |
| **Digit** | Data Analyst Agent | Precise, happiest in a spreadsheet |
| **Pitch** | Marketing Agent | Energetic, chases the best return |
| **Quill** | Content Writer Agent | Calm wordsmith |
| **Atlas** | Report Generator Agent | Organised, ties everything together |

The characters are original to this project and drawn as SVG in `src/components/characters.tsx`. Each can be shown as a head, a portrait or a full body holding the tool of its trade, with four expressions: neutral, thinking while it works, happy when it finishes and worried when something fails. Their short spoken lines ("Running the numbers.") are fixed phrases, not model output; the findings beneath them are the agent's real results.

## Analysing your own file

Attach a CSV file with the paperclip button, or drop it on the message box, and Digit analyses it in place of the sample data.

What Digit does with a file it has never seen:

1. **Profiles the columns:** works out whether each holds numbers, dates or text, and counts blanks and distinct values.
2. **Summarises the numbers:** total, mean, median, min, max and standard deviation, skipping ids, codes and years.
3. **Looks for patterns:** the main figure split by up to two categories, its trend by month, and the strongest link between two numeric columns.

It reads numbers the way people type them ("₹4,500", "12%", "(300)"), dates as day/month/year when the order is ambiguous, and files separated by commas, semicolons or tabs.

Limits and privacy:

- CSV, TSV or delimited text only, up to about 1 MB. The first 5,000 rows and 40 columns are analysed. Excel files must be saved as CSV first.
- The file is held in the browser's memory for the open chat and sent with each message. It is never written to browser storage or kept on the server.
- The answers, which quote a few example values from the file, are saved in the chat history like any other answer.
- In live mode the figures Digit produces are passed to the AI provider when another agent writes about them. **Do not attach confidential data.**

## Conversation and memory

The workspace is a chat window. Your messages and the answers stack in order, with the message box fixed at the bottom and the agent team in a panel beside it.

- **Conversation:** greetings, thanks and questions such as "what can you do?" are answered by the orchestrator itself, and no agent is called.
- **Memory:** within a chat NEWUS remembers earlier exchanges, so follow-ups such as "make it shorter" or "write that as an email" work in live mode.
- **Several chats:** "New chat" starts a fresh conversation. Earlier chats are listed in the sidebar and can be reopened or deleted. "New window" opens a separate chat in another browser tab.

How memory works:

- Chats are saved in the browser's local storage (up to 10 chats of 20 exchanges). The server stores nothing.
- The last 6 exchanges are sent with each new message. The planner reads them to work out what "it" or "that" refers to, and the Research and Writer agents receive them as context.
- Each chat has its own memory. Nothing carries over from one chat to another.
- In mock mode the conversation is still remembered, but rewording an earlier answer needs the AI model, and NEWUS says so.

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

## Switch on live AI (free)

1. Create a free key at https://console.groq.com/keys (or https://openrouter.ai/keys).
2. Copy `.env.example` to `.env.local` and paste the key after `GROQ_API_KEY=`.
3. Restart `npm run dev`. The sidebar changes from "Mock mode" to "Live AI".

On Vercel, add the same variable under **Project → Settings → Environment Variables**, then redeploy.

| Variable | Purpose |
| --- | --- |
| `NEWUS_LLM_PROVIDER` | `auto` (default), `groq`, `openrouter` or `mock`. `auto` uses whichever key is set. |
| `GROQ_API_KEY` | Free Groq key. Prefers `llama-3.3-70b-versatile`; if the key cannot use it, the app asks Groq which models are available and picks one. |
| `OPENROUTER_API_KEY` | Free OpenRouter key. Default model: `openrouter/free`. |
| `NEWUS_LLM_MODEL` | Optional model override. |

Keys are read on the server only. They are never given a `NEXT_PUBLIC_` prefix, never sent to the browser and never committed: `.env*` files are ignored by git, except `.env.example`.

A public deployment with a key lets any visitor use your free quota. Free tiers have rate limits rather than charges, so the cost of misuse is a temporarily exhausted quota, during which the app falls back to templates.

### Things to try

1. **"Analyse the sales data, evaluate marketing campaign performance and create a full report"** uses three agents.
2. In live mode, ask something general such as **"Explain how solar panels work"**: the planner picks the Research Agent and the model answers.
3. **Settings → Inject a tool failure**, then run any task: the first tool call fails, and the orchestrator retries the agent.
4. **Execution Center** shows each agent's instruction, tool calls and output for the run.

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
                              LLM provider interface ──▶ mock | Groq | OpenRouter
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
│  ├─ llm/                  provider interface, mock, Groq/OpenRouter client
│  └─ store/                localStorage store for history and settings
└─ data/                    fictional sales, campaigns and notes
```

### Design decisions

- **Hand-written orchestrator, not a framework.** The loop is about 150 lines in `src/lib/orchestrator/run.ts`. It is easy to read and explain, and it runs in a single serverless function.
- **Agents own their tools.** `src/lib/agents/catalog.ts` lists each agent's tools, and the orchestrator refuses any call outside that list.
- **Agents pass structured results.** Each agent returns a title, a Markdown body and a list of highlights. Later agents build on those.
- **One seam for AI providers.** Agents only use the `LLMProvider` interface in `src/lib/llm/types.ts`. Groq and OpenRouter share one client because both use the OpenAI chat format.
- **The model's plan is checked by code.** The AI planner returns JSON; unknown agents are dropped, the run order is fixed, and the same safety rules apply as in mock mode. If the reply is unusable, keyword rules take over.
- **No database.** Run history and settings stay in the browser's local storage.

## Deploying to Vercel

1. Push the repository to GitHub.
2. In Vercel, choose **Add New → Project** and import the repository. The defaults for Next.js are correct.
3. Optional: add `GROQ_API_KEY` under **Settings → Environment Variables** for live mode.
4. Deploy. Every later push redeploys automatically.

The sample CSV files are bundled with the API route through `outputFileTracingIncludes` in `next.config.ts`.

## Roadmap

- Let the model choose which tools to call inside each agent (model-driven tool calling).
- Read Excel files directly, without saving as CSV first.
- Run independent agents in parallel.
- Export reports as Markdown or PDF.

## Sample data

Everything in `src/data/` is invented for this project: a fictional retailer's monthly sales, eight fictional marketing campaigns and a short set of general-knowledge notes. None of it comes from a real company.
