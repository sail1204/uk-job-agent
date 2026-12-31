"""Give each job map coordinates, using the free postcodes.io lookup.

Only place names and postcodes from job adverts are sent. Answers are kept in
output/cache/places.json, so each place is asked for once.
"""
import json
import math
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote

API = "https://api.postcodes.io"
CACHE = Path(__file__).resolve().parent.parent / "output" / "cache" / "places.json"
POSTCODE = re.compile(r"\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b")
# Lower is preferred when several places share a name.
RANK = {"City": 0, "Town": 1, "Suburban Area": 2, "Village": 3}
NOT_PLACES = {"", "uk", "gb", "united kingdom", "england", "scotland", "wales", "northern ireland",
              "remote", "hybrid", "europe", "emea"}
ALIASES = {"greater london": "london", "central london": "london", "city of london": "london",
           "london area": "london", "newcastle upon tyne": "newcastle upon tyne"}
# Northern Ireland is not in the lookup's gazetteer.
EXTRA = {"belfast": [54.597, -5.930], "londonderry": [54.997, -7.309], "derry": [54.997, -7.309],
         "lisburn": [54.516, -6.058], "newry": [54.176, -6.340]}


def miles(a, b) -> float:
    """Straight-line distance between two [latitude, longitude] points."""
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))


def candidates(locations: list[str]) -> list[str]:
    """The postcodes and place names mentioned, in the order written."""
    out = []
    for text in locations:
        out += [f"postcode:{a}{b}" for a, b in POSTCODE.findall(text or "")]
        for part in re.split(r"[,;|/·()+]|\s-\s|\bor\b", POSTCODE.sub("", text or "")):
            name = " ".join(part.split()).lower()
            # "GB-London", "UK London", "London Office", "Brighton & Hove"
            name = re.sub(r"^(gb|uk)[\s-]+|\s+(office|area)$|\s*\(.*?\)|\s*&.*$", "", name).strip()
            name = ALIASES.get(name, name)
            if name not in NOT_PLACES and not re.search(r"\d", name) and len(name) < 40:
                out.append(name)
    return list(dict.fromkeys(out))[:8]


def _get(url: str):
    request = urllib.request.Request(url, headers={"User-Agent": "job-agent"})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            return json.load(response)["result"]
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return None
        raise


def lookup(name: str, get=_get) -> list | None:
    """[latitude, longitude, rank] for a place name or "postcode:..."."""
    if name.startswith("postcode:"):
        found = get(f"{API}/postcodes/{name[9:]}")
        return [found["latitude"], found["longitude"], -1] if found and found.get("latitude") else None
    if name in EXTRA:
        return EXTRA[name] + [0]
    found = [p for p in get(f"{API}/places?q={quote(name)}&limit=100") or []
             if (p.get("name_1") or "").lower() == name]
    if not found:
        return None
    best = min(found, key=lambda p: RANK.get(p.get("local_type"), 9))
    return [best["latitude"], best["longitude"], RANK.get(best.get("local_type"), 9)]


def add_coordinates(jobs: list[dict], get=_get, cache=CACHE) -> int:
    """Set latitude and longitude on each job. Returns how many could not be placed."""
    known = json.loads(cache.read_text()) if cache.exists() else {}
    wanted = {n for j in jobs for n in candidates(j["locations"] + [j.get("place", "")])} - set(known)

    def attempt(name):
        try:
            known[name] = lookup(name, get)
        except Exception:  # not cached, so it is tried again next time
            pass

    with ThreadPoolExecutor(8) as pool:
        list(pool.map(attempt, sorted(wanted)))
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(known))
    for j in jobs:
        found = [known[n] for n in candidates(j["locations"] + [j.get("place", "")]) if known.get(n)]
        # A city or town beats a village of the same name ("New York" is one, in Lincolnshire).
        best = min(found, key=lambda f: f[2], default=None)
        j["latitude"], j["longitude"] = (best[0], best[1]) if best else (None, None)
    return sum(j["latitude"] is None for j in jobs)
