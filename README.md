# Job Agent

Finds UK jobs from employers' careers sites and Reed, matches them against a CV, and shows them in a small web app.

**Status:** collection, search by words and meaning, and the Matcher agent work. Filling in applications and email alerts are not built. See [ARCHITECTURE.md](ARCHITECTURE.md).

## Goal
Job boards are noisy. The aim is a short daily list of roles that fit, with a reason for each. This first step gets real, current openings into one place; the next is ranking them by fit and measuring how well that ranking matches my own judgement.

## How it works
```mermaid
flowchart LR
  A[Employer careers sites<br/>and Reed] --> B[Collector: UK only,<br/>duplicates removed]
  B --> C[(SQLite)]
  C --> D[Search by words<br/>and meaning]
  C --> E[Matcher agent<br/>via MCP server]
  D --> F[Web app]
  E --> F
```

## Collect jobs (Python 3.12, standard library)
```bash
python3 -m job_agent.run                     # writes output/jobs.html
python3 -m unittest discover -s tests
python3 -m job_agent.export web/data/jobs-snapshot.json
```

## Web app (Next.js, SQLite)
```bash
cd web
cp .env.example .env          # set NEXTAUTH_SECRET
npm ci
npx prisma db push
node --env-file=.env scripts/import-snapshot.mjs
npm run dev                   # http://localhost:3000
```

## Limits
- Only the companies and Reed searches in `companies.json`. Workday is not covered.
- Title and location rules miss some roles and include some poor fits.
- The app updates only when you press **Refresh jobs** (needs `python3` on the machine running it).
- Searches show the first 100 results.
- The applications screen has not been tested.

## SuccessFactors careers sites

These have no usable feed, so `job_agent/successfactors.py` reads the careers pages one at a time and obeys each site's `robots.txt`. Add an employer to `companies.json` with `"source": "successfactors"` and the careers site address as `slug`. If its jobs name buildings instead of towns, add `"area": "United Kingdom"`. Pages already read are kept in `output/cache/` for a week. For a large international site, add a search filter to the address, such as `?locationsearch=United+Kingdom`. Tested on Transport for London, National Gas and Bertelsmann.

## Reed

Put your own key from reed.co.uk/developers in `web/.env` as `REED_API_KEY=`. Each `"source": "reed"` entry in `companies.json` is one keyword search across the UK, up to 500 jobs. Without a key these entries are skipped.

## Duplicates

`job_agent/dedupe.py` keeps one copy of identical adverts. When a job board (Reed) lists a job the employer also lists, the employer's copy is kept.

## Distance

`job_agent/places.py` gives each job coordinates using [postcodes.io](https://postcodes.io), a free UK lookup. If a town search finds nothing, the app shows the nearest jobs by straight-line distance.

## Semantic search

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements-semantic.txt
.venv/bin/python -c 'from sentence_transformers import SentenceTransformer as S; S("sentence-transformers/all-MiniLM-L6-v2").save("models/all-MiniLM-L6-v2")'
.venv/bin/python -m job_agent.semantic index
.venv/bin/python -m job_agent.semantic serve   # keep running beside the web app
```

Without the service the app falls back to keyword search. See [ARCHITECTURE.md](ARCHITECTURE.md).
