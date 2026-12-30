import unittest

from job_agent.filters import is_senior_product, near_london
from job_agent.run import collect, mark_new, render
from job_agent.sources import parse


class Location(unittest.TestCase):
    def test_accepts_london_nearby_and_uk_remote(self):
        for place in ["London", "London, UK", "Reading", "Cambridge, UK", "Remote (UK)",
                      "New York | London", "Cardiff, London or Remote (UK)"]:
            self.assertTrue(near_london([place]), place)

    def test_rejects_elsewhere(self):
        for place in ["New York", "US - Remote", "London, Ontario", "Cambridge, MA", "Remote", ""]:
            self.assertFalse(near_london([place]), place)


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
            self.assertTrue(near_london(parse(source, data)[0]["locations"]), source)

    def test_parses_smartrecruiters_and_workable(self):
        sr = {"content": [{"name": "D", "id": "1", "company": {"identifier": "X"},
                           "location": {"city": "London", "country": "gb"}}]}
        wk = {"jobs": [{"title": "E", "url": "https://e", "city": "London", "country": "United Kingdom"}]}
        for source, data in [("smartrecruiters", sr), ("workable", wk)]:
            self.assertTrue(near_london(parse(source, data)[0]["locations"]), source)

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
