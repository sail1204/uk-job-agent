# Architecture

**Status:** built: collector, web app, semantic search, MCP server, coordinator and the four agents. Not built: filling a form in a browser.

## Overview

One coordinator directs four agents. They reach the data through an MCP server. The coordinator is a LangGraph graph (planning → find → match → apply → check → report), the agents use an OpenAI model, and search uses LangChain.

```mermaid
flowchart TD
    U([You: ask, review, approve, submit]) <--> C[Coordinator]
    C --> F[Finder]
    C --> M[Matcher]
    C --> A[Applier]
    C --> K[Checker]
    F & M & A & K --> S[MCP server]
    S -- reads questions --> G[Greenhouse form]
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
| Web app | Job search, job details, profile, drafts to finish | Built |
| Vector index | Embeddings of job descriptions, served on `127.0.0.1:3002`, merged with keyword results | Built |
| MCP server | The only way agents read or change data. Eight tools, listed below | Built |
| Coordinator | Plans the work, passes results between agents, handles failures, limits how many jobs are processed. A LangGraph graph | Built |
| Finder | A model turns the request into searches and titles; code runs them | Built |
| Matcher | Scores jobs against your résumé and preferences, with reasons. The model (`gpt-4o-mini`) judges role fit and résumé match; location, freshness, pay and direct-from-employer are rules. Role fit is 45 points, résumé match 20, location 20, freshness 5, pay 5, direct 5. Results are ordered by title level first, then score | Built |
| Applier | Code fills known fields; a model drafts other questions and must quote the CV line that supports each | Built, Greenhouse only |
| Checker | A second model call rejects unsupported drafts, then marks complete drafts Ready | Built |

## Technology

| Technology | Used for | Status |
|---|---|---|
| LangChain | Splitting adverts, running the embedding model, the job retriever, the agents' tools | Built |
| LangGraph | The coordinator: each step is a node and state passes between them | Built. No saved checkpoints or pause yet |
| OpenAI API | The model behind the agents, through `langchain-openai`. Key in `web/.env` as `OPENAI_API_KEY` | Built |
| MCP | How agents read and change data, connected with LangChain's MCP adapter | Built |

With an OpenAI model, job adverts and the profile details an agent needs are sent to OpenAI. Embeddings stay on this computer.

## Tools

| Agent | MCP tools |
|---|---|
| Finder | `search_jobs` |
| Matcher | `get_job`, `save_score` |
| Applier | `start_draft`, `get_draft`, `save_draft` |
| Checker | `get_draft`, `save_draft`, `mark_ready` |

The coordinator reads `get_profile` once and hands the CV text to the agents. Code, not the model, decides which tool is called and when.

## Application states

```mermaid
stateDiagram-v2
    [*] --> Draft: an answer is missing
    [*] --> Ready: complete and checked
    Draft --> Ready: you answer, Checker approves
    Ready --> Draft: something is wrong
    Ready --> Applied: you submit on the employer's site
```

## Rules

- No agent has a tool to submit an application or to mark one Applied. If browser filling is added, a browser can click Submit, so that will need its own safeguard.
- Among agents, only the Checker can mark a draft Ready. It also becomes Ready when you fill the last required answer yourself.
- Story and motive questions are never drafted by a model.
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
2. MCP server (built)
3. Matcher (built)
4. Coordinator and Finder (built)
5. Applier and Checker for Greenhouse forms (built)
6. Filling the form in a browser
