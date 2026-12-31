# UK Job Agent

UK jobs from employer sites and Reed, matched against a CV, with a small web app.

A **multi-agent system** for a job search: a coordinator directs specialist agents, which reach the data only through an **MCP server**. A plain collector handles the parts that follow rules, AI handles the parts that need judgement, and a person approves and submits every application.

**Built with:** LangChain · LangGraph · Model Context Protocol (MCP) · OpenAI · sentence-transformers · Python · Next.js · TypeScript · Prisma · SQLite

## Agentic architecture

```mermaid
flowchart TD
    U([You: ask, review, approve, submit]) <--> C[Coordinator<br/>LangGraph]
    C --> F[Finder]
    C --> M[Matcher]
    C --> A[Applier]
    C --> K[Checker]
    F & M & A & K --> S[MCP server]
    A -- fills --> Br[Browser: application form]
    K -- reads --> Br
    S --> D[(Jobs: SQLite)]
    S --> V[(Vector index)]
    S --> P[(Profile and CV)]
    X[Collector] --> D
    X --> V

    classDef built fill:#FDE9C0,stroke:#B87214,color:#141412
    classDef planned fill:#FDFCF9,stroke:#8a8a85,stroke-dasharray:5 5,color:#141412
    class M,S,D,V,P,X built
    class C,F,A,K,Br planned
```

**Solid amber is built. Dashed is designed and not built yet.**

| Agent | Role | Status |
|---|---|---|
| Coordinator | Plans the work, passes results between agents, handles failures and limits cost | Designed |
| Finder | Finds jobs for a request | Designed |
| Matcher | Reads each advert against the CV, scores it and explains why | **Built** |
| Applier | Fills the form, saving a draft when an answer is missing | Designed |
| Checker | Compares every answer with the profile before a person sees it | Designed |

**Design choices**
- **Agents only reach data through MCP tools**, so what each one can do is explicit.
- **No agent has a submit tool.** Applications move from Draft to Ready to Applied, and only a person makes the last step.
- **Separate checking.** The agent that fills a form cannot approve its own work.
- **Rules where rules work.** Collecting, filtering, location, freshness and pay use plain code; the model judges only role fit and CV match.
- **Adverts are untrusted text**, treated as information and never as instructions.

Full detail, including each agent's tools: [ARCHITECTURE.md](ARCHITECTURE.md).

## Technology

| Technology | Used for | Status |
|---|---|---|
| Model Context Protocol (MCP) | Server with `search_jobs`, `get_job`, `get_profile`, `save_score` | In use |
| LangChain | Splitting adverts, embeddings, a custom retriever, connecting the agent to MCP tools, structured model output | In use |
| OpenAI `gpt-4o-mini` | The Matcher's judgement | In use |
| LangGraph | The coordinator, with saved state and a pause for approval | Installed, not used yet |
| sentence-transformers, `all-MiniLM-L6-v2` | Search by meaning, running on the local machine | In use |
| Hybrid search | Keyword and meaning results merged with reciprocal rank fusion | In use |
| Python | Collector, agent, MCP server, search service | In use |
| Next.js, TypeScript, Prisma, SQLite | Web app and database | In use |

## The problem
Job boards are noisy, and many employers only advertise on their own careers sites. The aim is a short list of roles that fit, with a reason for each.

## What it does
- **Collects** jobs from 125 employers' careers sites (Greenhouse, Ashby, Lever, SmartRecruiters, Workable and SuccessFactors) and from four Reed searches. About 4,850 UK jobs on 31 December 2026.
- **Cleans** them: UK only, one copy of each, and the employer's listing wins over a job board's.
- **Searches** by words and by meaning, and shows the advert sentence closest to your search.
- **Finds the nearest jobs** when a town has none.
- **Matches** jobs to a CV: a score out of 100, what fits and what is missing.

## Run it
Needs Python 3.12 and Node.js. Reading a PDF CV uses macOS; a `.docx` CV works elsewhere.

**1. Collect jobs**
```bash
python3 -m job_agent.export web/data/jobs-snapshot.json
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
python3 -m venv .venv && .venv/bin/pip install -r requirements-semantic.txt
.venv/bin/python -c 'from sentence_transformers import SentenceTransformer as S; S("sentence-transformers/all-MiniLM-L6-v2").save("models/all-MiniLM-L6-v2")'
.venv/bin/python -m job_agent.semantic index
.venv/bin/python -m job_agent.semantic serve   # keep running beside the web app
```
Without it the app searches by keywords only.

**4. Run the Matcher** (optional)

Create an account in the app, upload a CV, put `OPENAI_API_KEY` in `web/.env`, then:
```bash
.venv/bin/python -m job_agent.matcher --places London --jobs 30
```
Tick **Best matches for me** on the job search page. This costs money on your OpenAI account.

## Your data
- The CV, profile, database and keys stay in folders that git ignores.
- **The Matcher sends your CV to OpenAI**, with names, email addresses, phone numbers and links removed by pattern matching, plus your notice period, salary and right-to-work answers if you filled them in. Work history and employer names are included. Check this is acceptable before running it.
- Place names and postcodes from adverts, and towns you search for, are sent to [postcodes.io](https://postcodes.io).
- Reed jobs show Reed's icon, loaded from reed.co.uk.

## Adding sources
Add entries to `companies.json`.

- **SuccessFactors** sites have no usable feed, so pages are read one at a time, following each site's `robots.txt`. Use `"source": "successfactors"` and the careers site address as `slug`. If jobs name buildings instead of towns, add `"area": "United Kingdom"`. For a large international site, add a filter such as `?locationsearch=United+Kingdom`.
- **Reed** needs your own key from reed.co.uk/developers as `REED_API_KEY` in `web/.env`. Each entry is one keyword search, up to 500 jobs.

Check a site's terms before collecting from it. This is meant for one person's job search.

## Limits
- Only the employers and searches configured. Workday is not covered.
- Location and title rules miss some roles and include some poor fits.
- Meaning search can confuse related words: "customer payments" also finds supplier payment roles. Its cut-off for relevance is too generous.
- Match scores have **not been tested** against human judgement, and only a batch of jobs is scored at a time.
- Jobs update when you press **Refresh jobs**. Searches show the first 100 results.

## Tests
```bash
python3 -m unittest discover -s tests          # skips the search-by-meaning tests
.venv/bin/python -m unittest discover -s tests # all of them
```
