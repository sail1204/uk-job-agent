"""Fetch, filter, mark what is new, and write a page of results.

    python3 -m job_agent.run
"""
import html
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

from job_agent.filters import is_senior_product, in_uk
from job_agent import reed
from job_agent.sources import fetch

ROOT = Path(__file__).resolve().parent.parent


def load_companies() -> list[dict]:
    companies = json.loads((ROOT / "companies.json").read_text())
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


def mark_new(jobs: list[dict], seen: dict) -> dict:
    """Flag jobs not seen on an earlier day and return the updated record."""
    today = date.today().isoformat()
    for j in jobs:
        j["new"] = seen.get(j["url"], today) == today
        seen.setdefault(j["url"], today)
    return seen


def render(jobs: list[dict], failed: list[str]) -> str:
    esc = html.escape

    def table(rows):
        if not rows:
            return "<p>None.</p>"
        out = []
        for j in sorted(rows, key=lambda j: (not j["new"], j["company"], j["title"])):
            link = esc(j["url"]) if j["url"].startswith("https://") else "#"
            badge = '<span class="new">new</span>' if j["new"] else ""
            out.append(f'<tr><td>{esc(j["company"])}</td><td><a href="{link}">{esc(j["title"])}</a> {badge}</td>'
                       f'<td>{esc(" · ".join(x for x in j["locations"] if x))}</td></tr>')
        return "<table><tr><th>Company</th><th>Role</th><th>Location</th></tr>" + "".join(out) + "</table>"

    senior = [j for j in jobs if is_senior_product(j["title"])]
    other = [j for j in jobs if not is_senior_product(j["title"])]
    problems = ("<h2>Feeds that failed</h2><ul>" + "".join(f"<li>{esc(f)}</li>" for f in failed) + "</ul>") if failed else ""
    return f"""<!doctype html><meta charset="utf-8"><title>UK jobs</title>
<style>
body{{font-family:"Plus Jakarta Sans",-apple-system,sans-serif;background:#FDFCF9;color:#141412;max-width:960px;margin:40px auto;padding:0 20px}}
table{{width:100%;border-collapse:collapse;font-size:14px}} td,th{{text-align:left;padding:8px;border-bottom:1px solid #E2E2DE;vertical-align:top}}
a{{color:#B87214}} .new{{background:#FDE9C0;color:#7A4F10;border-radius:99px;padding:2px 8px;font-size:11px}}
summary{{cursor:pointer;margin:28px 0 10px;font-weight:600}}
</style>
<h1>Jobs in the UK</h1>
<p>{date.today():%d %B %Y} · {len(jobs)} jobs · {len(senior)} senior product roles</p>
<h2>Senior product roles</h2>{table(senior)}
<details><summary>All other UK jobs ({len(other)})</summary>{table(other)}</details>
{problems}"""


def main() -> None:
    out = ROOT / "output"
    out.mkdir(exist_ok=True)
    seen_file = out / "seen.json"
    seen = json.loads(seen_file.read_text()) if seen_file.exists() else {}
    jobs, failed = collect(load_companies())
    seen_file.write_text(json.dumps(mark_new(jobs, seen), indent=1))
    (out / "jobs.html").write_text(render(jobs, failed))
    senior = [j for j in jobs if is_senior_product(j["title"])]
    print(f"{len(jobs)} UK jobs, {len(senior)} senior product roles, {len(failed)} feeds failed")
    for j in sorted(senior, key=lambda j: j["company"]):
        print(f"  {j['company']}: {j['title']}")
    for f in failed:
        print("  FAILED", f)
    print(out / "jobs.html")


if __name__ == "__main__":
    main()
