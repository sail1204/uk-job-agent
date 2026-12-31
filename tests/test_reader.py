import unittest

try:
    from job_agent.agents import reader
except ImportError:
    reader = None


def box(label, type="text", group="", name=""):
    return {"name": name, "type": type, "label": label, "group": group, "required": "*" in label, "options": []}


@unittest.skipIf(reader is None, "agent libraries are not installed")
class Reader(unittest.TestCase):
    def test_never_clicks_anything_that_sends_or_signs_in(self):
        clicks = [{"id": n, "text": t} for n, t in enumerate(
            ["Apply now", "Submit application", "Send", "Sign in to apply", "Apply with LinkedIn", "Accept all"])]
        self.assertEqual([c["text"] for c in reader.allowed(clicks)], ["Apply now"])

    def test_tells_an_application_form_from_a_search_box(self):
        self.assertFalse(reader.is_application_form([box("Search jobs"), box("Location")]))
        self.assertTrue(reader.is_application_form([box("Full name*"), box("Email*", "email"), box("Resume", "file")]))

    def test_reads_questions_in_the_same_shape_as_greenhouse(self):
        fields = reader.to_fields([box("First name*"), box("Resume/CV", "file"), box("LinkedIn URL"),
                                   box("Yes", "radio", "Do you use our product?*"),
                                   box("No", "radio", "Do you use our product?*")])
        self.assertEqual([(f["label"], f["type"], f["profile"]) for f in fields],
                         [("First name", "contact", "firstName"), ("Resume/CV", "resume", ""),
                          ("LinkedIn URL", "profile", "linkedin"), ("Do you use our product?", "question", "")])
        self.assertEqual(fields[3]["options"], ["Yes", "No"])


if __name__ == "__main__":
    unittest.main()
