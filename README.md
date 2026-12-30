# Job Agent

Finds jobs in and around London from companies' own public job feeds, and shows them in a small web app.

**Status:** fetching, rule-based filtering and search work. Model scoring and email alerts are not built.

## Goal
Job boards are noisy. The aim is a short daily list of roles that fit, with a reason for each. This first step gets real, current openings into one place; the next is ranking them by fit and measuring how well that ranking matches my own judgement.

## How it works
```mermaid
flowchart LR
  A[Company job feeds<br/>Greenhouse, Ashby, Lever,<br/>SmartRecruiters, Workable] --> B[Keep London,<br/>nearby and UK remote]
  B --> C[Mark senior<br/>product roles]
  C --> D[Snapshot]
  D --> E[Web app:<br/>search and save]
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
- Only the companies in `companies.json`. Workday is not covered.
- Title and location rules miss some roles and include some poor fits.
- The app updates only when you press **Refresh jobs** (needs `python3` on the machine running it).
- Searches show the first 100 results.
- Resume review and the applications screen have not been tested.
