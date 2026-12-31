# UK Job Agent

UK jobs from employer sites and Reed, matched against a CV, with a small web app.

A **multi-agent system** for a job search: a coordinator directs specialist agents, which reach the data only through an **MCP server**. A plain collector handles the parts that follow rules, AI handles the parts that need judgement, and a person approves and submits every application.

**Built with:** LangChain · LangGraph · Model Context Protocol (MCP) · OpenAI · embeddings (sentence-transformers) · hybrid search · Python · Next.js · TypeScript · Prisma · SQLite

## Agentic architecture

```mermaid
flowchart TD
    U([You: ask]) --> C[Coordinator<br/>LangGraph]
    C --> F[Finder]
    C --> M[Matcher]
    C --> A[Applier]
    C --> K[Checker]
    F & M & A & K --> S[MCP server]
    S --> D[(Jobs and drafts: SQLite)]
    S --> V[(Vector index)]
    S --> P[(Profile and CV)]
    S -- reads questions --> G[Greenhouse form]
    A -- other sites --> R2[Reader agent<br/>Playwright + model]
    R2 -- looks and clicks only --> E[Employer application page]
    X[Collector] --> D
    X --> V
    D --> W[Web app]
    W --> R([You: answer, review, submit])
```

The graph: planning → find → match → apply → check → report. If nothing is found it widens to the whole UK once.

| Agent | Role | Status |
|---|---|---|
| Coordinator | Decides which agent works next, passes results on, skips failures and limits how many jobs are processed | **Built** |
| Finder | Turns a request in plain words into searches and job titles | **Built** |
| Matcher | Reads each advert against the CV, scores it and explains why | **Built** |
| Applier | Prepares a draft from your profile and CV, leaving open what only you can answer | **Built** |
| Reader | For jobs outside Greenhouse, opens the application page, finds the form and reads its questions | **Built**, early |
| Checker | Rejects drafted answers the CV does not support, and marks complete drafts Ready | **Built** |

**Design choices**
- **Agents only reach data through MCP tools**, so what each one can do is explicit.
- **No agent has a submit tool.** Agents prepare Draft and Ready applications; you submit on the employer's site and mark them Applied.
- **Each agent gets only its own tools.** The Finder cannot write, and the Applier cannot mark its own work Ready.
- **Stories stay yours.** "Describe a time" and "why us" questions are never drafted: in testing, the model made up details.
- **Separate checking.** A second model call reviews each drafted answer. It can miss things, so read them before use.
- **Rules where rules work.** Collecting, filtering, location, freshness and pay use plain code; the model judges only role fit and CV match.
- **Adverts are untrusted text**, treated as information and never as instructions.

Full detail, including each agent's tools: [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Embeddings and search

An embedding turns a piece of text into a list of numbers, placed so that texts with similar meaning sit close together. A search for one wording can then find an advert that uses another.

```mermaid
flowchart LR
    A[Job advert] --> C[Chunks] --> E[Embedding model] --> V[(Vector index)]
    Q[Your search] --> E2[Same model] --> S[Cosine similarity]
    V --> S --> F[Reciprocal rank fusion]
    Q --> K[Word matching] --> F
    F --> R[Ranked jobs]
```

| Step | How it works here |
|---|---|
| Model | `all-MiniLM-L6-v2`, 384 numbers per vector, run on this computer with no API key |
| Chunking | Adverts are split into pieces of up to 700 characters with 100 overlap, because the model reads only about 256 word pieces at a time. Each piece starts with the job title and company |
| Index | 41,871 vectors for 4,850 jobs (31 December 2026), in one NumPy file. Every vector is compared, so there is no vector database |
| Updates | A hash of each job's text means only new or changed jobs are embedded again |
| Scoring | Cosine similarity. A job scores as well as its best piece; anything below 0.25 is dropped |
| Word ranking | In the web app, jobs with every word in the title or company come first; each group is ordered by BM25 |
| Hybrid | The word-match and meaning lists are merged by position: each adds 1 / (60 + position) |
| Explanation | For the top 100 meaning results, the sentence from the best piece closest to your search is shown |

The web app and the MCP `search_jobs` tool both use it, so the Finder agent searches by meaning too. If the search service is not running, both fall back to word matching. The retriever is written as a LangChain retriever. The agents use retrieved jobs to decide and draft; there is no chat that answers from them.

Code: [semantic.py](job_agent/search/semantic.py).

## Technology

| Technology | Used for | Status |
|---|---|---|
| Model Context Protocol (MCP) | Server with `search_jobs`, `get_job`, `get_profile`, `save_score`, `start_draft`, `get_draft`, `save_draft`, `mark_ready` | In use |
| LangChain | Splitting adverts, embeddings, a custom retriever, connecting the agents to MCP tools, structured model output | In use |
| OpenAI `gpt-4o-mini` | Planning searches, judging fit, drafting and checking answers | In use |
| LangGraph | The coordinator graph | In use |
| sentence-transformers, `all-MiniLM-L6-v2` | Search by meaning, running on the local machine | In use |
| Hybrid search | Keyword and meaning results merged with reciprocal rank fusion | In use |
| Python | Collector, agents, MCP server, search service | In use |
| Next.js, TypeScript, Prisma, SQLite | Web app and database | In use |

## The problem
Job boards are noisy, and many employers only advertise on their own careers sites. The aim is a short list of roles that fit, with a reason for each.

## What it does
- **Collects** jobs from 125 employers' careers sites (Greenhouse, Ashby, Lever, SmartRecruiters, Workable and SuccessFactors) and from four Reed searches. About 4,850 UK jobs on 31 December 2026.
- **Cleans** them: UK only, one copy of each, and the employer's listing wins over a job board's.
- **Searches** by words and by meaning, and shows the advert sentence closest to your search.
- **Finds the nearest jobs** when a town has none.
- **Fills your profile** from an uploaded CV, without replacing anything you typed.
- **Matches** jobs to a CV: a score out of 100, what fits and what is missing.
- **Prepares applications:** Greenhouse publishes its questions; for other sites the Reader agent reads them from the page. It fills what is known, lists what you still need to answer, and remembers your answers.

## Layout

```
job_agent/
  collect/        reads jobs from employers and Reed, filters, removes duplicates (no AI)
  search/         search by meaning
  agents/         coordinator, Finder, Matcher, Applier, Checker, Reader
  server/         MCP server: the agents' only way to the data
  applications/   reads CVs and application forms, fills what is known
  text.py         shared text clean-up
config/           companies and searches to collect from
web/              Next.js app
tests/            Python tests
docs/             architecture
```

## Run it
Needs Python 3.12 and Node.js. Reading a PDF CV uses macOS; a `.docx` CV works elsewhere.

**1. Collect jobs**
```bash
python3 -m job_agent.collect.export web/data/jobs-snapshot.json
```

**2. Start the web app**
```bash
cd web
cp .env.example .env          # set NEXTAUTH_SECRET
npm ci
npx prisma db push
node --env-file=.env scripts/import-snapshot.mjs
npm run dev                   # http://localhost:3000
```

**3. Add search by meaning** (optional, no API key, about 1 GB of libraries)
```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -c 'from sentence_transformers import SentenceTransformer as S; S("sentence-transformers/all-MiniLM-L6-v2").save("models/all-MiniLM-L6-v2")'
.venv/bin/python -m job_agent.search.semantic index
.venv/bin/python -m job_agent.search.semantic serve   # keep running beside the web app
```
Without it the app searches by keywords only.

**4. Run the agents** (optional, needs step 3)

Create an account in the app, upload a CV, put `OPENAI_API_KEY` in `web/.env`, then:
```bash
.venv/bin/python -m job_agent.agents.coordinator "Find head of product roles in London and prepare the best 2"
```
Drafts appear on the **Applications** page, and **Best matches for me** on the job search page shows the scores. `python -m job_agent.agents.matcher` runs the scoring alone. This costs money on your OpenAI account.

## Your data
- The CV, profile, database and keys stay in folders that git ignores.
- **Uploading a CV fills empty profile boxes.** Code on your computer reads name, email, phone and links. With an OpenAI key, the CV text, with those removed, is also sent to OpenAI to read employer, job title, city, notice period and salary, and only words found in the CV are kept. Right to work is never guessed.
- **The agents send your CV to OpenAI**, with names, email addresses, phone numbers and links removed by pattern matching, plus your notice period, salary and right-to-work answers if you filled them in. Work history and employer names are included. Your contact details are filled into drafts by plain code. Check this is acceptable before running it.
- Place names and postcodes from adverts, and towns you search for, are sent to [postcodes.io](https://postcodes.io).
- Reed jobs show Reed's icon, loaded from reed.co.uk.

## Adding sources
Add entries to `config/companies.json`.

- **SuccessFactors** sites have no usable feed, so pages are read one at a time, following each site's `robots.txt`. Use `"source": "successfactors"` and the careers site address as `slug`. If jobs name buildings instead of towns, add `"area": "United Kingdom"`. For a large international site, add a filter such as `?locationsearch=United+Kingdom`.
- **Reed** needs your own key from reed.co.uk/developers as `REED_API_KEY` in `web/.env`. Each entry is one keyword search, up to 500 jobs.

Check a site's terms before collecting from it. This is meant for one person's job search.

## Limits
- Only the employers and searches configured. Workday is not covered.
- Location and title rules miss some roles and include some poor fits.
- Meaning search can confuse related words: "customer payments" also finds supplier payment roles. Its cut-off for relevance is too generous.
- Match scores have **not been tested** against human judgement, and only a batch of jobs is scored at a time.
- The Reader needs Google Chrome. It cannot type, upload or submit. It stops at sign-ins and bot checks. On one job from each of five sites it read Ashby, Lever and Workable forms; Reed wanted a sign-in and SmartRecruiters showed a bot check. It misses yes/no buttons and the choices in custom dropdowns.
- Nothing fills in a form in a browser: you copy the answers across.
- A draft becomes Ready only when every required answer is there, so most start as Draft.
- Jobs update when you press **Refresh jobs**. Searches show the first 100 results.

## Tests
```bash
python3 -m unittest discover -s tests          # skips the search-by-meaning tests
.venv/bin/python -m unittest discover -s tests # all of them
```
