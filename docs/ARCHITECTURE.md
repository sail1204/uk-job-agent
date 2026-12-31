# Architecture

**Status:** built: collector, web app, semantic search, MCP server, coordinator, four agents and the Reader. Not built: filling a form in a browser.

## Overview

One coordinator directs four agents, and the Applier calls a fifth, the Reader, for application pages outside Greenhouse. They reach the data through an MCP server. The coordinator is a LangGraph graph (planning → find → match → apply → check → report), the agents use an OpenAI model, and search uses LangChain.

```mermaid
flowchart TD
    U([You: ask, review, approve, submit]) <--> C[Coordinator]
    C --> F[Finder]
    C --> M[Matcher]
    C --> A[Applier]
    C --> K[Checker]
    F & M & A & K --> S[MCP server]
    S -- reads questions --> G[Greenhouse form]
    A -- other sites --> R2[Reader agent<br/>Playwright + model]
    R2 -- looks and clicks only --> E[Employer application page]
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
| MCP server | The only way agents read or change data. Nine tools, listed below | Built |
| Coordinator | Plans the work, passes results between agents, handles failures, limits how many jobs are processed. A LangGraph graph | Built |
| Finder | A model turns the request into searches and titles; code runs them | Built |
| Matcher | Scores jobs against your résumé and preferences, with reasons. The model (`gpt-4o-mini`) judges role fit and résumé match; location, freshness, pay and direct-from-employer are rules. Role fit is 45 points, résumé match 20, location 20, freshness 5, pay 5, direct 5. Results are ordered by title level first, then score | Built |
| Applier | Code fills known fields; a model drafts other questions and must quote the CV line that supports each | Built. Uses the Reader for sites other than Greenhouse |
| Checker | A second model call rejects unsupported drafts, then marks complete drafts Ready | Built |

## Tools

| Agent | MCP tools |
|---|---|
| Finder | `search_jobs` |
| Matcher | `get_job`, `save_score` |
| Applier | `start_draft`, `get_job`, `save_form`, `get_draft`, `save_draft` |
| Reader | No MCP tools. Reads a page in a fresh browser; its only actions are clicks towards the form and declining cookies |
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

Technology and the search pipeline are described in the [README](../README.md#embeddings-and-search).
