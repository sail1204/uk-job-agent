"""Read public job-board feeds and return jobs in one shape."""
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from job_agent.collect import reed
from job_agent.collect.dates import day
from job_agent.collect.successfactors import fetch_site
from job_agent.text import tidy, to_text, unescape_to_text

URLS = {
    "greenhouse": "https://boards-api.greenhouse.io/v1/boards/{}/jobs?content=true",
    "ashby": "https://api.ashbyhq.com/posting-api/job-board/{}",
    "lever": "https://api.lever.co/v0/postings/{}?mode=json",
    "smartrecruiters": "https://api.smartrecruiters.com/v1/companies/{}/postings?country=gb&limit=100",
    "workable": "https://apply.workable.com/api/v1/widget/accounts/{}?details=true",
}


def _lever_description(job: dict) -> str:
    parts = [job.get("descriptionPlain")]
    parts += [f"{section.get('text', '')}\n{to_text(section.get('content'))}" for section in job.get("lists") or []]
    parts.append(job.get("additionalPlain"))
    return tidy("\n\n".join(p for p in parts if p))


def parse(source: str, data) -> list[dict]:
    if source == "greenhouse":
        return [{"title": j["title"].strip(), "locations": [j["location"]["name"]],
                 "url": j["absolute_url"], "posted": day(j.get("first_published")), "description": unescape_to_text(j.get("content"))} for j in data["jobs"]]
    if source == "ashby":
        return [{"title": j["title"].strip(),
                 "locations": [j.get("location") or ""]
                 + [s.get("location") or "" for s in j.get("secondaryLocations") or []],
                 "url": j.get("jobUrl") or "", "posted": day(j.get("publishedAt")),
                 "description": tidy(j.get("descriptionPlain")) or to_text(j.get("descriptionHtml"))} for j in data["jobs"]]
    if source == "lever":
        return [{"title": j["text"].strip(),
                 "locations": j["categories"].get("allLocations") or [j["categories"].get("location") or ""],
                 "url": j["hostedUrl"], "posted": day(j.get("createdAt")), "description": _lever_description(j)} for j in data]
    if source == "smartrecruiters":
        jobs = []
        for j in data["content"]:
            place = j["location"]
            where = [f"{place.get('city') or ''}, United Kingdom"]
            if place.get("remote"):
                where.append("Remote UK")
            jobs.append({"title": j["name"].strip(), "locations": where,
                         "url": f"https://jobs.smartrecruiters.com/{j['company']['identifier']}/{j['id']}",
                         "posted": day(j.get("releasedDate")),
                         "description": ""})  # needs one request per job, see add_descriptions
        return jobs
    if source == "workable":
        jobs = []
        for j in data["jobs"]:
            places = j.get("locations") or [j]
            where = [f"{p.get('city') or ''}, {p.get('country') or ''}" for p in places]
            if j.get("telecommuting") and any(p.get("country") == "United Kingdom" for p in places):
                where.append("Remote UK")
            jobs.append({"title": j["title"].strip(), "locations": where, "url": j["url"], "posted": day(j.get("published_on")), "description": to_text(j.get("description"))})
        return jobs
    raise ValueError(f"unknown source {source!r}")


def _get(url: str):
    request = urllib.request.Request(url, headers={"User-Agent": "job-agent"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def fetch(source: str, slug: str) -> list[dict]:
    if source == "reed":  # a keyword search: the slug is the words to search for
        return reed.search(slug)
    if source == "successfactors":  # no feed: the slug is the careers site address
        return fetch_site(slug)
    url = URLS[source].format(slug)
    data = _get(url)
    if source == "smartrecruiters":  # returns at most 100 per request
        while len(data["content"]) < data["totalFound"]:
            page = _get(f"{url}&offset={len(data['content'])}")["content"]
            if not page:
                break
            data["content"] += page
    return parse(source, data)


def smartrecruiters_description(url: str) -> str:
    company, job = url.rstrip("/").split("/")[-2:]
    detail = _get(f"https://api.smartrecruiters.com/v1/companies/{company}/postings/{job}")
    sections = detail["jobAd"]["sections"]
    order = ["jobDescription", "qualifications", "additionalInformation", "companyDescription"]
    return tidy("\n\n".join(f"{sections[k].get('title', '')}\n{to_text(sections[k].get('text'))}"
                              for k in order if sections.get(k, {}).get("text")))


def describe_job(url: str) -> str:
    if url.startswith("https://www.reed.co.uk/"):
        return reed.description(url)
    return smartrecruiters_description(url)


# Feeds that leave the description out of their job list.
NEEDS_REQUEST = ("https://jobs.smartrecruiters.com/", "https://www.reed.co.uk/")


def add_descriptions(jobs: list[dict], known: dict[str, str], describe=describe_job) -> int:
    """Fill in missing descriptions, reusing earlier ones. Returns how many are still missing."""
    wanted = []
    for j in jobs:
        if not j["description"] and j["url"].startswith(NEEDS_REQUEST):
            j["description"] = known.get(j["url"], "")
            if not j["description"]:
                wanted.append(j)

    def attempt(j):
        try:
            j["description"] = describe(j["url"])
        except Exception:  # left empty, and tried again on the next refresh
            pass

    with ThreadPoolExecutor(6) as pool:
        list(pool.map(attempt, wanted))
    return sum(not j["description"] for j in jobs)
