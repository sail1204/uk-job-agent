# Architecture

**Status:** the collector, the web app, semantic search, the MCP server (four tools) and the Matcher are built. The other agents are a plan.

## Overview

One coordinator directs four agents. They reach the data through an MCP server. The coordinator is a LangGraph graph, the agents use an OpenAI model, and search uses LangChain.

```mermaid
flowchart TD
    U([You: ask, review, approve, submit]) <--> C[Coordinator]
    C --> F[Finder]
    C --> M[Matcher]
    C --> A[Applier]
    C --> K[Checker]
    F & M & A & K --> S[MCP server]
    A -- fills --> B[Browser: application form]
    K -- reads --> B
    S --> D[(Job database, SQLite)]
    S --> V[(Vector index)]
    S --> P[(Profile, résumé, saved answers)]
    X[Collector] --> D
    X --> V
```

## Parts

| Part | Role | Status |
|---|---|---|
| Collector | Reads employer sites and Reed, filters to the UK, removes duplicates, adds map coordinates. Plain code, no AI | Built |
| Web app | Job search, job details, profile | Built |
| Vector index | Embeddings of job descriptions, served on `127.0.0.1:3002`, merged with keyword results | Built |
| MCP server | The only way agents read or change data. `search_jobs`, `get_job`, `get_profile`, `save_score` so far | Built |
| Coordinator | Plans the work, passes results between agents, handles failures, limits how many jobs are processed. A LangGraph graph | Planned |
| Finder | Finds jobs for a request | Planned |
| Matcher | Scores jobs against your résumé and preferences, with reasons. The model (`gpt-4o-mini`) judges role fit and résumé match; location, freshness, pay and direct-from-employer are rules. Role fit is 45 points, résumé match 20, location 20, freshness 5, pay 5, direct 5. Results are ordered by title level first, then score | Built |
| Applier | Fills an application from your profile. Saves a draft when an answer is missing | Planned |
| Checker | Compares every answer with your profile before you see it | Planned |

## Technology

| Technology | Used for | Status |
|---|---|---|
| LangChain | Splitting adverts, running the embedding model, the job retriever, the agents' tools | Search parts built |
| LangGraph | The coordinator: each agent is a node, state is saved, and the graph pauses for your approval | Installed, not used yet |
| OpenAI API | The model behind the agents, through `langchain-openai`. Key in `web/.env` as `OPENAI_API_KEY` | Used by the Matcher |
| MCP | How agents read and change data, connected with LangChain's MCP adapter | Built |

With an OpenAI model, job adverts and the profile details an agent needs are sent to OpenAI. Embeddings stay on this computer.

## Tools

| Agent | MCP tools | Browser |
|---|---|---|
| Finder | `search_jobs`, `get_job` | No |
| Matcher | `get_job`, `get_profile`, `save_score` | No |
| Applier | `get_job`, `get_profile`, `save_draft`, `save_answer` | Fills the form |
| Checker | `get_profile`, `get_draft`, `mark_ready` | Reads the form |

## Application states

```mermaid
stateDiagram-v2
    [*] --> Draft: an answer is missing
    [*] --> Ready: complete and checked
    Draft --> Ready: you answer, Checker approves
    Ready --> Draft: something is wrong
    Ready --> Applied: you press Submit
```

## Rules

- No agent has a tool to submit an application or to mark one Applied. A browser can click a Submit button, so the Applier must also be instructed not to, and that needs testing.
- Only the Checker can mark a job Ready.
- You tick consent boxes, answer diversity questions, solve CAPTCHAs, create accounts and sign in.
- Job adverts and web pages are untrusted text. Agents treat them as information, never as instructions.
- A missing answer is asked, never guessed.

## Semantic search

- `all-MiniLM-L6-v2` runs on this computer through LangChain, so search needs no API key.
- Long adverts are split into pieces, because the model reads only a short stretch of text at a time.
- Vectors are kept in `output/vectors.npz` and compared directly. At a few thousand jobs, no vector database is needed.
- Keyword and meaning results are merged with reciprocal rank fusion.
- Keywords and filters stay, for exact needs such as location and salary.
- Test: 10 searches, keyword and semantic results side by side, each marked relevant or not.

## Build order

1. Embeddings and hybrid search (built; the 10-search test is still to do)
2. MCP server (built; drafts and answers tools still to add)
3. Matcher (built)
4. Coordinator and Finder
5. Applier and Checker, starting with Greenhouse forms
