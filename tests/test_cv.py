import unittest

from job_agent.applications.cv import contact_details, parse, redact

CV = """ALEX EXAMPLE | Product Leader
Leeds | alex@example.com | +44 7700 900123 | linkedin.com/in/alex-example
Head of Product, Acme Ltd
See https://example.org/product
"""


class FakeModel:
    def __init__(self, reply):
        self.reply, self.seen = reply, ""

    def with_structured_output(self, schema):
        return self

    def invoke(self, messages):
        self.seen = messages[-1][1]
        return self.reply


class Cv(unittest.TestCase):
    def test_reads_name_and_contact_details(self):
        found = contact_details(CV)
        self.assertEqual((found["firstName"], found["lastName"]), ("Alex", "Example"))
        self.assertEqual(found["email"], "alex@example.com")
        self.assertEqual(found["phone"], "+44 7700 900123")
        self.assertEqual(found["phoneCountry"], "United Kingdom")
        self.assertEqual(found["linkedin"], "https://www.linkedin.com/in/alex-example")
        self.assertNotIn("website", found)  # an unlabelled link may not be theirs

    def test_a_heading_is_not_a_name(self):
        self.assertNotIn("firstName", contact_details("Curriculum Vitae\nAlex Example"))

    def test_the_model_sees_no_contact_details_and_cannot_invent(self):
        model = FakeModel({"employer": "Acme Ltd", "jobTitle": "Chief Wizard", "city": "Leeds",
                           "noticePeriod": None, "salary": "", "rightToWorkUk": "Yes"})
        found = parse(CV, model=model)
        for private in ("alex@", "7700", "linkedin.com", "ALEX"):
            self.assertNotIn(private, model.seen)
        self.assertEqual((found["employer"], found["city"]), ("Acme Ltd", "Leeds"))
        for key in ("jobTitle", "noticePeriod", "salary", "rightToWorkUk"):
            self.assertNotIn(key, found)

    def test_redacts_github_addresses(self):
        self.assertNotIn("alexex", redact("github.com/alexex"))


if __name__ == "__main__":
    unittest.main()
