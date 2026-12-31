"""The Finder agent: turn a request into searches, then run them through the MCP server."""
from pydantic import BaseModel, Field

from job_agent.collect.places import lookup, miles
from job_agent.agents.common import call

NEARBY_MILES = 25
# Looked up by name for any product request, whatever the model suggests.
PRODUCT_TITLES = ["VP product", "vice president product", "chief product officer", "head of product",
                  "product director", "director of product"]


class Plan(BaseModel):
    searches: list[str] = Field(description="4 short job searches, 2 to 5 words each", min_length=1, max_length=6)
    titles: list[str] = Field(description="Exact job titles to look up, such as 'head of product'", max_length=8)
    places: list[str] = Field(description="UK towns or cities named in the request; ['London'] if it names none")
    prepare: int = Field(ge=0, le=5, description="How many applications the request asks to prepare; 0 if none")


async def plan(model, request: str, resume: str) -> Plan:
    return await model.with_structured_output(Plan).ainvoke([
        ("system", "Plan a UK job search. Follow the request; use the résumé only to fill in what it leaves out."),
        ("user", f"<request>{request}</request>\n<resume>\n{resume}\n</resume>")])


def near(job: dict, places: list[str], centres: list) -> bool:
    """It names a wanted place, is remote, or is within reach of one. Postcodes need the distance."""
    text = (job["location"] or "").lower()
    if any(p.lower() in text for p in places) or "remote" in text:
        return True
    if job.get("latitude") is None:
        return False
    return any(miles(c, (job["latitude"], job["longitude"])) <= NEARBY_MILES for c in centres)


def centres_of(places: list[str]) -> list:
    return [found[:2] for p in places if p and (found := lookup(p.lower()))]  # "" means anywhere


async def find(tools: dict, wanted: Plan, limit: int) -> list[dict]:
    """Jobs with a wanted title first, then each search in turn, so one search does not fill the batch."""
    centres = centres_of(wanted.places)
    titles = list(wanted.titles)
    if any("product" in t.lower() for t in titles):
        titles += [t for t in PRODUCT_TITLES if t.lower() not in [x.lower() for x in titles]]
    targets = {}
    for title in titles:
        for job in await call(tools, "search_jobs", query="", title_words=title):
            if near(job, wanted.places, centres):
                targets.setdefault(job["id"], job)
    groups, seen = [], set(targets)
    for search in wanted.searches:
        group = []
        for place in wanted.places:
            for job in await call(tools, "search_jobs", query=search, location=place, limit=25):
                if job["id"] not in seen:
                    seen.add(job["id"])
                    group.append(job)
        groups.append(group)
    longest = max((len(g) for g in groups), default=0)
    others = [g[i] for i in range(longest) for g in groups if i < len(g)]
    return (list(targets.values()) + others)[:limit]
