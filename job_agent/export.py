"""Write a one-off snapshot of the current jobs as JSON, for loading into an app.

    python3 -m job_agent.export path/to/snapshot.json
"""
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from job_agent.filters import is_senior_product
from job_agent.run import ROOT, collect


def main() -> None:
    target = Path(sys.argv[1])
    companies = json.loads((ROOT / "companies.json").read_text())
    system = {c["name"]: c["source"] for c in companies}
    jobs, failed = collect(companies)
    rows = [{"id": "feed-" + hashlib.sha1(j["url"].encode()).hexdigest()[:16],
             "title": j["title"], "company": j["company"],
             "location": " · ".join(dict.fromkeys(x for x in j["locations"] if x)),
             "source": system[j["company"]].capitalize(), "sourceUrl": j["url"],
             "seniorProduct": is_senior_product(j["title"])}
            for j in jobs if j["url"].startswith("https://")]
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps({"takenAt": datetime.now(timezone.utc).isoformat(), "jobs": rows}, indent=1))
    print(f"{len(rows)} jobs written, {sum(r['seniorProduct'] for r in rows)} senior product, {len(failed)} feeds failed")


if __name__ == "__main__":
    main()
