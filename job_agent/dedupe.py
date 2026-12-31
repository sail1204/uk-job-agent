"""Keep one copy of each job, preferring the employer's own listing over a job board's."""
import re

JOB_BOARDS = {"reed"}
GENERIC_PLACE = {"uk", "gb", "united", "kingdom", "england", "remote", "hybrid"}
SAME_TEXT = 0.6  # share of a board advert's word runs that the employer's advert also has


def _words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", (text or "").lower())


def _runs(text: str) -> set:
    words = _words(text)
    return {tuple(words[i:i + 8]) for i in range(len(words) - 7)}


def _places(job: dict) -> set:
    return set(_words(" ".join(job["locations"]))) - GENERIC_PLACE


def _same_place(a: dict, b: dict) -> bool:
    x, y = _places(a), _places(b)
    return bool(x & y) or not x or not y


def _same_company(a: str, b: str) -> bool:
    x, y = set(_words(a)), set(_words(b))
    return bool(x and y) and (x <= y or y <= x)  # "Monzo" and "Monzo Bank Ltd"


def dedupe(jobs: list[dict]) -> list[dict]:
    # First, repeats that nothing tells apart: the same advert posted again under a new link.
    unique = {}
    for j in jobs:
        key = tuple(" ".join(_words(x)) for x in
                    (j["title"], j["company"], " ".join(j["locations"]), j["description"])) + (j["source"],)
        unique.setdefault(key if j["description"] else j["url"], j)

    direct = {}
    for j in unique.values():
        if j["source"] not in JOB_BOARDS:
            direct.setdefault(" ".join(_words(j["title"])), []).append(j)

    def listed_by_employer(j):
        for d in direct.get(" ".join(_words(j["title"])), []):
            if not _same_place(j, d):
                continue
            if _same_company(j["company"], d["company"]):
                return True
            runs = _runs(j["description"])  # an agency posts under its own name
            if runs and len(runs & _runs(d["description"])) / len(runs) >= SAME_TEXT:
                return True
        return False

    return [j for j in unique.values() if j["source"] not in JOB_BOARDS or not listed_by_employer(j)]
