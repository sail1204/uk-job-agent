# UK Job Agent

UK jobs from employer sites and Reed, matched against a CV, with a small web app.

A personal learning project in building agent systems: a plain collector for the parts that follow rules, and AI only where judgement is needed. It never sends an application.

## The problem
Job boards are noisy, and many employers only advertise on their own careers sites. The aim is a short list of roles that fit, with a reason for each.

## What it does
- **Collects** jobs from 125 employers' careers sites (Greenhouse, Ashby, Lever, SmartRecruiters, Workable and SuccessFactors) and from four Reed searches. About 4,850 UK jobs on 31 December 2026.
- **Cleans** them: UK only, one copy of each, and the employer's listing wins over a job board's.
- **Searches** by words and by meaning, and shows the advert sentence closest to your search.
- **Finds the nearest jobs** when a town has none.
- **Matches** jobs to a CV: a score out of 100, what fits and what is missing.

## How it works
```mermaid
flowchart LR
  A[Employer careers sites<br/>and Reed] --> B[Collector:<br/>plain Python]
  B --> C[(SQLite)]
  B --> V[(Vector index)]
  C --> M[MCP server]
  M --> E[Matcher agent<br/>OpenAI model]
  E --> M
  C --> F[Web app:<br/>Next.js]
  V --> F
```

| Part | Built with |
|---|---|
| Collector | Python standard library |
| Search by meaning | LangChain, `all-MiniLM-L6-v2`, running locally |
| Matcher | LangChain, MCP, `gpt-4o-mini` |
| Web app | Next.js, Prisma, SQLite |

The Finder, Applier and Checker agents, and a LangGraph coordinator to direct them, are designed but **not built**. See [ARCHITECTURE.md](ARCHITECTURE.md).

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
