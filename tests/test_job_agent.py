import tempfile
import unittest
from pathlib import Path

from job_agent.dates import day
from job_agent.dedupe import dedupe
from job_agent.filters import is_senior_product, in_uk
from job_agent.places import add_coordinates, candidates
from job_agent.reed import search
from job_agent.run import collect, mark_new, render
from job_agent.sources import add_descriptions, parse
from job_agent.successfactors import fetch_site, parse_job
from job_agent.text import to_text, unescape_to_text


class SuccessFactors(unittest.TestCase):
    ROW = '<a href="/tfl/job/Palestra-Product-Owner/12/">Product Owner</a>'
    JOB = ('<h1 itemprop="title">Product Owner</h1><span class="jobGeoLocation">Palestra, TfL</span>'
           '<span itemprop="description" class="jobdescription"><div><span>Own</span> the backlog &amp; ship</div>'
           '</span><p>footer</p>')

    def site(self, robots):
        def get(url):
            if url.endswith("robots.txt"):
                return robots
            return self.ROW if "/search/" in url else self.JOB
        with tempfile.TemporaryDirectory() as cache:
            return fetch_site("https://x.test/tfl", get=get, pause=0, cache=cache)

    def test_a_job_page_is_read_only_once(self):
        asked = []

        def get(url):
            asked.append(url)
            if url.endswith("robots.txt"):
                return ""
            return self.ROW if "/search/" in url else self.JOB

        with tempfile.TemporaryDirectory() as cache:
            for _ in range(2):
                fetch_site("https://x.test/tfl", get=get, pause=0, cache=cache)
        self.assertEqual(sum("/job/" in u for u in asked), 1)

    def test_reads_a_job(self):
        job = self.site("User-agent: *\nDisallow: /services/")[0]
        self.assertEqual(job, {"title": "Product Owner", "locations": ["Palestra, TfL"],
                               "url": "https://x.test/tfl/job/Palestra-Product-Owner/12/", "posted": None,
                               "description": "Own the backlog & ship"})

    def test_reads_the_layout_that_only_has_metadata(self):
        page = ('<meta property="og:title" content="HR Partner"><meta itemprop="streetAddress" content="Slough">'
                '<span class="jobdescription">Text</span>')
        job = parse_job(page, "https://x.test/job/a/1/")
        self.assertEqual((job["title"], job["locations"]), ("HR Partner", ["Slough"]))

    def test_obeys_robots_rules(self):
        with self.assertRaises(PermissionError):
            self.site("User-agent: *\nDisallow: /tfl/")

    def test_company_area_counts_as_the_location(self):
        jobs, _ = collect([{"name": "T", "source": "successfactors", "slug": "s", "area": "London"}],
                          fetcher=lambda *_: [{"title": "A", "locations": ["Palestra"], "url": "https://a"}])
        self.assertEqual(len(jobs), 1)


class Reed(unittest.TestCase):
    def test_reads_every_page_and_keeps_the_employer(self):
        def get(url):
            skip = int(url.split("resultsToSkip=")[1])
            job = {"jobTitle": " Product Manager ", "employerName": f"Firm {skip}", "locationName": "Otley",
                   "jobUrl": f"https://www.reed.co.uk/jobs/pm/{skip}"}
            return {"totalResults": 2, "results": [job]}

        found = search("product manager", get=get)
        jobs, _ = collect([{"name": "Reed: pm", "source": "reed", "slug": "pm", "area": "United Kingdom"}],
                          fetcher=lambda *_: found)
        self.assertEqual([(j["company"], j["title"], j["source"]) for j in jobs],
                         [("Firm 0", "Product Manager", "reed"), ("Firm 1", "Product Manager", "reed")])


class Duplicates(unittest.TestCase):
    TEXT = "we are looking for a product manager to own the roadmap and ship with the team"

    def job(self, source, company="Monzo", url="u", place="London", text=None):
        return {"title": "Product Manager", "company": company, "locations": [place], "url": url,
                "source": source, "description": self.TEXT if text is None else text}

    def kept(self, *jobs):
        return [j["url"] for j in dedupe(list(jobs))]

    def test_employer_listing_beats_the_job_board(self):
        board = self.job("reed", company="Monzo Bank Ltd", url="board", text="different words")
        self.assertEqual(self.kept(board, self.job("greenhouse", url="own")), ["own"])

    def test_an_agency_copy_is_matched_by_its_text(self):
        agency = self.job("reed", company="Some Agency", url="board")
        self.assertEqual(self.kept(agency, self.job("greenhouse", url="own")), ["own"])

    def test_different_jobs_are_both_kept(self):
        own = self.job("greenhouse", url="own")
        elsewhere = self.job("reed", url="leeds", place="Leeds")
        other = self.job("reed", company="Some Agency", url="other", text="another job entirely")
        self.assertEqual(self.kept(own, elsewhere, other), ["own", "leeds", "other"])

    def test_identical_repeats_are_dropped(self):
        self.assertEqual(self.kept(self.job("reed", url="a"), self.job("reed", url="b")), ["a"])


class Dates(unittest.TestCase):
    def test_reads_each_source_format(self):
        for value in ["2026-12-30T16:44:19.766Z", "30/12/2026", "Wed Dec 30 02:00:00 UTC 2026", 1798588800000]:
            self.assertEqual(day(value), "2026-12-30T00:00:00Z", value)
        self.assertIsNone(day(""))
        self.assertIsNone(day("soon"))


class Places(unittest.TestCase):
    def test_reads_names_and_postcodes(self):
        self.assertEqual(candidates(["Peterborough, GB, PE7 8FD"]), ["postcode:PE78FD", "peterborough"])
        self.assertEqual(candidates(["Remote - United Kingdom"]), [])
        self.assertEqual(candidates(["GB-London", "London Office - Hybrid", "UK London"]), ["london"])

    def test_a_city_beats_a_village_of_the_same_name(self):
        rows = {"london": [{"name_1": "London", "local_type": "City", "latitude": 51.5, "longitude": -0.1}],
                "new york": [{"name_1": "New York", "local_type": "Village", "latitude": 53.0, "longitude": -0.1}]}

        def get(url):
            name = url.split("q=")[1].split("&")[0].replace("%20", " ")
            return rows.get(name, [])

        jobs = [{"locations": ["New York | London"]}, {"locations": ["Nowhere"]}]
        with tempfile.TemporaryDirectory() as folder:
            missing = add_coordinates(jobs, get=get, cache=Path(folder) / "p.json")
        self.assertEqual((jobs[0]["latitude"], missing), (51.5, 1))


class Location(unittest.TestCase):
    def test_accepts_london_nearby_and_uk_remote(self):
        for place in ["London", "London, UK", "Reading", "Cambridge, UK", "Remote (UK)",
                      "New York | London", "Cardiff, London or Remote (UK)",
                      "Manchester", "Edinburgh, Scotland", "Leeds, UK", "York", "Cardiff, Wales"]:
            self.assertTrue(in_uk([place]), place)

    def test_rejects_elsewhere(self):
        for place in ["New York", "US - Remote", "London, Ontario", "Cambridge, MA", "Remote", "",
                      "Birmingham, AL", "Manchester, NH", "Sydney, New South Wales", "New York"]:
            self.assertFalse(in_uk([place]), place)


class Title(unittest.TestCase):
    def test_accepts_product_leadership(self):
        for title in ["Head of Product", "Product Director, Flex", "VP Product", "Lead Product Manager",
                      "Principal AI Product Manager", "Product Lead, Growth", "Chief Product Officer"]:
            self.assertTrue(is_senior_product(title), title)

    def test_rejects_other_roles(self):
        for title in ["Events Lead, Product & Financial Services", "Director of Product Design",
                      "Lead Product Designer", "Product Manager", "Head of Product Marketing",
                      "Lead Engineer, Product Platform", "Head of Product Security"]:
            self.assertFalse(is_senior_product(title), title)


class Pipeline(unittest.TestCase):
    def test_parses_each_source(self):
        gh = {"jobs": [{"title": "A", "location": {"name": "London"}, "absolute_url": "https://a"}]}
        ashby = {"jobs": [{"title": "B", "location": "Paris", "secondaryLocations": [{"location": "London"}],
                           "jobUrl": "https://b"}]}
        lever = [{"text": "C", "categories": {"location": "London"}, "hostedUrl": "https://c"}]
        for source, data in [("greenhouse", gh), ("ashby", ashby), ("lever", lever)]:
            self.assertTrue(in_uk(parse(source, data)[0]["locations"]), source)

    def test_parses_smartrecruiters_and_workable(self):
        sr = {"content": [{"name": "D", "id": "1", "company": {"identifier": "X"},
                           "location": {"city": "London", "country": "gb"}}]}
        wk = {"jobs": [{"title": "E", "url": "https://e", "city": "London", "country": "United Kingdom"}]}
        for source, data in [("smartrecruiters", sr), ("workable", wk)]:
            self.assertTrue(in_uk(parse(source, data)[0]["locations"]), source)

    def test_html_becomes_plain_text(self):
        self.assertEqual(to_text("<p>Own the <b>roadmap</b></p><ul><li><p>Ship</p></li></ul><script>x()</script>"),
                         "Own the roadmap\n\n• Ship")
        self.assertEqual(unescape_to_text("&lt;p&gt;Fish &amp;amp; chips&lt;/p&gt;"), "Fish & chips")

    def test_descriptions_are_fetched_once_and_failures_left_empty(self):
        base = "https://jobs.smartrecruiters.com/X/"
        jobs = [{"url": base + n, "description": ""} for n in ["old", "new", "broken"]]
        asked = []

        def describe(url):
            asked.append(url)
            if url.endswith("broken"):
                raise OSError("down")
            return "fresh"

        missing = add_descriptions(jobs, {base + "old": "saved"}, describe)
        self.assertEqual([j["description"] for j in jobs], ["saved", "fresh", ""])
        self.assertEqual((missing, sorted(asked)), (1, [base + "broken", base + "new"]))

    def test_one_failed_feed_does_not_stop_the_run(self):
        def fake(source, slug):
            if slug == "bad":
                raise OSError("down")
            return [{"title": "Head of Product", "locations": ["London"], "url": "https://x"}]
        jobs, failed = collect([{"name": n, "source": "s", "slug": n} for n in ["ok", "bad"]], fake)
        self.assertEqual((len(jobs), len(failed)), (1, 1))

    def test_keeps_company_order_when_fetching_in_parallel(self):
        def fake(source, slug):
            return [{"title": slug, "locations": ["London"], "url": "https://" + slug}]
        jobs, _ = collect([{"name": n, "source": "s", "slug": n} for n in "abc"], fake)
        self.assertEqual([j["company"] for j in jobs], ["a", "b", "c"])

    def test_only_unseen_jobs_are_new(self):
        jobs = [{"url": "https://old"}, {"url": "https://new"}]
        mark_new(jobs, {"https://old": "2000-01-01"})
        self.assertEqual([j["new"] for j in jobs], [False, True])

    def test_page_escapes_feed_text_and_unsafe_links(self):
        page = render([{"company": "X", "title": "<script>", "locations": ["London"],
                        "url": "javascript:alert(1)", "new": True}], [])
        self.assertNotIn("<script>", page)
        self.assertNotIn("javascript:", page)


if __name__ == "__main__":
    unittest.main()
