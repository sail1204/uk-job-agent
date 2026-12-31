"""Fetch the configured employers and searches, keeping the UK jobs."""
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from job_agent.collect.filters import in_uk
from job_agent.collect import reed
from job_agent.collect.sources import fetch

ROOT = Path(__file__).resolve().parents[2]


def load_companies() -> list[dict]:
    companies = json.loads((ROOT / "config" / "companies.json").read_text())
    # Without a key, Reed searches are left out rather than reported as broken.
    return [c for c in companies if c["source"] != "reed" or reed.key()]


def collect(companies: list[dict], fetcher=fetch) -> tuple[list[dict], list[str]]:
    def attempt(c):
        try:
            return c, fetcher(c["source"], c["slug"]), None
        except Exception as error:  # one broken feed must not stop the run
            return c, [], error

    jobs, failed = [], []
    with ThreadPoolExecutor(8) as pool:
        for c, found, error in pool.map(attempt, companies):
            if error:
                failed.append(f"{c['name']}: {error}")
            # "area" is for employers who give only a building name. It decides, but is not shown.
            jobs += [{"company": c["name"], **j, "source": c["source"], "place": c.get("place", "")} for j in found
                     if in_uk(j["locations"] + [c.get("area", "")])]
    return list({j["url"]: j for j in jobs}.values()), failed

