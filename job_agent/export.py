"""Write a one-off snapshot of the current jobs as JSON, for loading into an app.

    python3 -m job_agent.export path/to/snapshot.json
"""
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from job_agent.dedupe import dedupe
from job_agent.filters import is_senior_product
from job_agent.places import add_coordinates
from job_agent.run import collect, load_companies
from job_agent.sources import add_descriptions


LABELS = {"successfactors": "SuccessFactors", "smartrecruiters": "SmartRecruiters"}


def main() -> None:
    target = Path(sys.argv[1])
    companies = load_companies()
    searches = {c["name"] for c in companies if c["source"] == "reed"}
    jobs, failed = collect(companies)
    previous = json.loads(target.read_text())["jobs"] if target.exists() else []
    missing = add_descriptions(jobs, {j["sourceUrl"]: j.get("description") or "" for j in previous})
    before = len(jobs)
    jobs = dedupe(jobs)
    print(f"{before - len(jobs)} duplicate listings left out")
    print(f"{add_coordinates(jobs)} of {len(jobs)} jobs could not be placed on the map")
    rows = [{"id": "feed-" + hashlib.sha1(j["url"].encode()).hexdigest()[:16],
             "title": j["title"], "company": j["company"],
             "location": " · ".join(dict.fromkeys(x for x in j["locations"] if x)),
             "source": LABELS.get(j["source"], j["source"].capitalize()), "sourceUrl": j["url"],
             "seniorProduct": is_senior_product(j["title"]),
             "latitude": j["latitude"], "longitude": j["longitude"],
             "description": j["description"], "postedAt": j.get("posted"),
             "salaryMin": j.get("salaryMin"), "salaryMax": j.get("salaryMax"),
             "salaryCurrency": j.get("salaryCurrency")}
            for j in jobs if j["url"].startswith("https://")]
    target.parent.mkdir(parents=True, exist_ok=True)
    if not rows:
        sys.exit("No jobs fetched; keeping the previous snapshot.")
    snapshot = {"takenAt": datetime.now(timezone.utc).isoformat(),
                "failedCompanies": [f.split(": ", 1)[0] for f in failed if not f.startswith("Reed: ")],
                # A failed search covers many employers, so its jobs are kept by source.
                "failedSources": ["Reed"] if any(f.startswith("Reed: ") for f in failed) else [],
                "jobs": rows}
    partial = target.with_suffix(".tmp")
    partial.write_text(json.dumps(snapshot, indent=1))
    partial.replace(target)
    target.with_suffix(".meta.json").write_text(json.dumps({"takenAt": snapshot["takenAt"]}))
    print(f"{len(rows)} jobs written, {sum(r['seniorProduct'] for r in rows)} senior product, {len(failed)} feeds failed, "
          f"{missing} without a description")


if __name__ == "__main__":
    main()
