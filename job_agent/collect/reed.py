"""Search Reed (reed.co.uk) through its official API.

Needs REED_API_KEY, in the environment or in web/.env. The key is the username
of a basic sign-in, with an empty password. It is never printed or saved here.
"""
import base64
import json
import os
import urllib.request
from pathlib import Path
from urllib.parse import urlencode

from job_agent.collect.dates import day
from job_agent.text import to_text

API = "https://www.reed.co.uk/api/1.0"
ENV_FILE = Path(__file__).resolve().parents[2] / "web" / ".env"
PAGE_SIZE = 100  # the most Reed returns at once
MAX_JOBS = 500  # per search, to stay well within the request limit


def key() -> str:
    if os.environ.get("REED_API_KEY"):
        return os.environ["REED_API_KEY"].strip()
    if ENV_FILE.exists():
        for line in ENV_FILE.read_text().splitlines():
            name, _, value = line.partition("=")
            if name.strip() == "REED_API_KEY":
                return value.strip().strip("\"'")
    return ""


def _get(url: str):
    sign_in = base64.b64encode(f"{key()}:".encode()).decode()
    request = urllib.request.Request(url, headers={"User-Agent": "job-agent", "Authorization": f"Basic {sign_in}"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def search(keywords: str, get=_get) -> list[dict]:
    results = []
    while len(results) < MAX_JOBS:
        query = urlencode({"keywords": keywords, "resultsToTake": PAGE_SIZE, "resultsToSkip": len(results)})
        data = get(f"{API}/search?{query}")
        results += data["results"]
        if not data["results"] or len(results) >= data["totalResults"]:
            break
    return [{"title": j["jobTitle"].strip(), "company": (j.get("employerName") or "Unknown employer").strip(),
             "locations": [j.get("locationName") or ""], "url": j["jobUrl"], "posted": day(j.get("date")),
             # Reed uses 0 or nothing when the advert gives no figure.
             "salaryMin": int(j.get("minimumSalary") or 0) or None,
             "salaryMax": int(j.get("maximumSalary") or 0) or None,
             "salaryCurrency": j.get("currency"),
             "description": ""}  # search gives only the opening lines, see description()
            for j in results]


def description(url: str, get=_get) -> str:
    job_id = url.rstrip("/").split("/")[-1].split("?")[0]
    return to_text(get(f"{API}/jobs/{int(job_id)}").get("jobDescription"))
