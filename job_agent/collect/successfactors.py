"""Read a SuccessFactors (jobs2web) careers site, which has no feed we can use.

The "slug" for this source is the careers site's address, for example
https://london-gov.jobs2web.com/tfl. Pages are requested one at a time, and
only if the site's robots.txt allows them.
"""
import hashlib
import html
import json
import re
import time
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

from job_agent.collect.dates import day
from job_agent.text import tidy, to_text

AGENT = "job-agent"
PAUSE = 0.3  # seconds between requests
MAX_PAGES = 40
CACHE = Path(__file__).resolve().parents[2] / "output" / "cache"
KEEP = 7 * 24 * 3600  # read a job page again after a week, in case the advert changed
JOB_LINK = re.compile(r'href="([^"]*/job/[^"]+/\d+/)"')


def _get(url: str) -> str:
    request = urllib.request.Request(url, headers={"User-Agent": AGENT})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read().decode("utf-8", "replace")


def job_links(page: str, base: str) -> list[str]:
    return list(dict.fromkeys(urljoin(base, html.unescape(link)) for link in JOB_LINK.findall(page)))


class _Job(HTMLParser):
    """Pick out the title, location and description of one job page."""

    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.found = {"title": [], "location": [], "description": []}
        self.field, self.tag, self.depth = None, None, 0
        self.meta = {}  # used by layouts with no visible title or location

    def handle_starttag(self, tag, attrs):
        if self.field:
            self.depth += tag == self.tag
            self._keep(self.get_starttag_text())
            return
        attrs = dict(attrs)
        if tag == "meta":
            name = attrs.get("property") or attrs.get("itemprop")
            self.meta.setdefault(name, attrs.get("content") or "")
            return
        classes = (attrs.get("class") or "").split()
        if attrs.get("itemprop") == "title":
            field = "title"
        elif "jobGeoLocation" in classes:
            field = "location"
        elif "jobdescription" in classes:
            field = "description"
        else:
            return
        if not self.found[field]:  # some templates repeat a block
            self.field, self.tag, self.depth = field, tag, 1

    def handle_endtag(self, tag):
        if not self.field:
            return
        self.depth -= tag == self.tag
        if not self.depth:
            self.field = None
        else:
            self._keep(f"</{tag}>")

    def handle_data(self, data):
        self._keep(data)

    def handle_entityref(self, name):
        self._keep(f"&{name};")

    def handle_charref(self, name):
        self._keep(f"&#{name};")

    def _keep(self, text):
        if self.field:
            self.found[self.field].append(text)


def parse_job(page: str, url: str) -> dict:
    parser = _Job()
    parser.feed(page)
    parser.close()
    found = {k: "".join(v) for k, v in parser.found.items()}
    title = tidy(to_text(found["title"])) or tidy(parser.meta.get("og:title"))
    if not title:
        raise ValueError(f"no job title on {url}; the page layout may differ")
    place = tidy(to_text(found["location"])) or tidy(parser.meta.get("streetAddress"))
    return {"title": title, "locations": [place], "posted": day(parser.meta.get("datePosted")),
            "url": url, "description": to_text(found["description"])}


def fetch_site(site: str, get=_get, pause=PAUSE, cache=None) -> list[dict]:
    """A "?..." ending on the address is passed to the site's search, to narrow a large one."""
    site, _, query = site.partition("?")
    site = site.rstrip("/")
    store = Path(cache or CACHE) / (hashlib.sha1(f"v2 {site}?{query}".encode()).hexdigest()[:12] + ".json")
    known = json.loads(store.read_text()) if store.exists() else {}
    root = "{0.scheme}://{0.netloc}".format(urlparse(site))
    rules = RobotFileParser()
    try:
        rules.parse(get(root + "/robots.txt").splitlines())
    except urllib.error.HTTPError as error:
        if error.code != 404:  # no rules file means nothing is disallowed
            raise

    def read(url):
        if not rules.can_fetch(AGENT, url):
            raise PermissionError(f"robots.txt does not allow {url}")
        time.sleep(pause)
        return get(url)

    links = {}
    for _ in range(MAX_PAGES):
        # Sites differ in page size, so start where the jobs seen so far end.
        found = job_links(read(f"{site}/search/?q=&{query}&startrow={len(links)}"), site + "/")
        new = [link for link in found if link not in links]
        if not new:
            break
        links.update(dict.fromkeys(new))
    if not links:
        raise ValueError("no jobs found; the site may not be SuccessFactors")
    # Any failed page fails the whole company, so the app keeps its earlier jobs.
    # What was read before the failure is saved, so the next run carries on from there.
    now, jobs = time.time(), []
    try:
        for link in links:
            saved = known.get(link)
            if not saved or now - saved["read"] > KEEP:
                saved = known[link] = {"read": now, "job": parse_job(read(link), link)}
            jobs.append(saved["job"])
    finally:
        store.parent.mkdir(parents=True, exist_ok=True)
        store.write_text(json.dumps({k: v for k, v in known.items() if k in links}))
    return jobs
