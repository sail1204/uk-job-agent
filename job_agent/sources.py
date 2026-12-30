"""Read public job-board feeds and return jobs in one shape."""
import json
import urllib.request

URLS = {
    "greenhouse": "https://boards-api.greenhouse.io/v1/boards/{}/jobs",
    "ashby": "https://api.ashbyhq.com/posting-api/job-board/{}",
    "lever": "https://api.lever.co/v0/postings/{}?mode=json",
    "smartrecruiters": "https://api.smartrecruiters.com/v1/companies/{}/postings?country=gb&limit=100",
    "workable": "https://apply.workable.com/api/v1/widget/accounts/{}",
}


def parse(source: str, data) -> list[dict]:
    if source == "greenhouse":
        return [{"title": j["title"].strip(), "locations": [j["location"]["name"]],
                 "url": j["absolute_url"]} for j in data["jobs"]]
    if source == "ashby":
        return [{"title": j["title"].strip(),
                 "locations": [j.get("location") or ""]
                 + [s.get("location") or "" for s in j.get("secondaryLocations") or []],
                 "url": j.get("jobUrl") or ""} for j in data["jobs"]]
    if source == "lever":
        return [{"title": j["text"].strip(),
                 "locations": j["categories"].get("allLocations") or [j["categories"].get("location") or ""],
                 "url": j["hostedUrl"]} for j in data]
    if source == "smartrecruiters":
        jobs = []
        for j in data["content"]:
            place = j["location"]
            where = [f"{place.get('city') or ''}, United Kingdom"]
            if place.get("remote"):
                where.append("Remote UK")
            jobs.append({"title": j["name"].strip(), "locations": where,
                         "url": f"https://jobs.smartrecruiters.com/{j['company']['identifier']}/{j['id']}"})
        return jobs
    if source == "workable":
        jobs = []
        for j in data["jobs"]:
            places = j.get("locations") or [j]
            where = [f"{p.get('city') or ''}, {p.get('country') or ''}" for p in places]
            if j.get("telecommuting") and any(p.get("country") == "United Kingdom" for p in places):
                where.append("Remote UK")
            jobs.append({"title": j["title"].strip(), "locations": where, "url": j["url"]})
        return jobs
    raise ValueError(f"unknown source {source!r}")


def _get(url: str):
    request = urllib.request.Request(url, headers={"User-Agent": "job-agent"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)


def fetch(source: str, slug: str) -> list[dict]:
    url = URLS[source].format(slug)
    data = _get(url)
    if source == "smartrecruiters":  # returns at most 100 per request
        while len(data["content"]) < data["totalFound"]:
            page = _get(f"{url}&offset={len(data['content'])}")["content"]
            if not page:
                break
            data["content"] += page
    return parse(source, data)
