import asyncio
import json
import unittest

from job_agent.applications import forms
from job_agent.agents.titles import title_rank

try:
    from job_agent.agents import applier, checker, coordinator, finder, matcher
except ImportError:  # the agent packages are only in .venv
    coordinator = None


def field(key, label, **extra):
    return {"key": key, "label": label, "required": True, "type": "question", "profile": "", "options": [],
            "value": "", "source": "", **extra}


class StatusQuestion(unittest.TestCase):
    OPTIONS = ["Citizen", "Permanent Resident", "Visa Holder", "Require Sponsorship"]

    def test_a_list_of_statuses_is_answered_from_the_profile(self):
        label = "Will you require sponsorship for employment visa status?"
        self.assertEqual(forms.kind("q1", label, "", self.OPTIONS), ("profile", "workStatus"))

    def test_a_uk_status_is_not_used_for_another_country(self):
        label = "Do you require visa sponsorship to work in the US?"
        self.assertEqual(forms.kind("q1", label, "", self.OPTIONS), ("question", ""))


class FormTests(unittest.TestCase):
    def test_consent_and_diversity_are_never_filled(self):
        for label in ("I consent to the privacy notice", "What is your gender?", "Do you have a criminal record?"):
            self.assertEqual(forms.kind("question_1", label, "")[0], "yours")

    def test_uk_answer_is_not_used_for_another_country(self):
        self.assertEqual(forms.kind("q", "Do you have the right to work in the UK?", ""), ("profile", "rightToWorkUk"))
        self.assertEqual(forms.kind("q", "Do you have the right to work in Germany?", ""), ("question", ""))

    def test_saved_answers_beat_the_profile_and_choices_must_be_offered(self):
        fields = [field("a", "Notice period", type="profile", profile="noticePeriod"),
                  field("b", "Sponsorship?", options=["Yes", "No"])]
        forms.fill_known(fields, {"noticePeriod": "1 month"}, {"notice period": "3 months", "sponsorship": "Maybe"}, "")
        self.assertEqual(fields[0]["value"], "3 months")
        self.assertEqual(fields[1]["value"], "")
        self.assertEqual(forms.missing(fields), ["Sponsorship?"])


class TitleTests(unittest.TestCase):
    def test_seniority_of_the_title_decides_the_order(self):
        titles = ["Senior Product Manager", "Product Director", "VP, Product", "Head of Product Tax"]
        self.assertEqual(sorted(titles, key=title_rank, reverse=True),
                         ["VP, Product", "Product Director", "Senior Product Manager", "Head of Product Tax"])


@unittest.skipUnless(coordinator, "needs .venv")
class AgentTests(unittest.TestCase):
    def test_the_applier_is_never_asked_for_personal_facts(self):
        fields = [field("a", "Do you require visa sponsorship?"), field("b", "Why do you want to work here?"),
                  field("c", "List your payments experience"), field("d", "Describe a time you led a turnaround")]
        self.assertEqual([f["key"] for f in applier.open_questions(fields)], ["c"])

    def test_an_answer_needs_real_evidence(self):
        answers = [applier.Answer(key="a", answer="Yes, six years.", evidence="led payments  product"),
                   applier.Answer(key="b", answer="Yes", evidence="managed a team of fifty")]
        kept = applier.supported(answers, [field("a", "x"), field("b", "y")], "Led payments product for six years.")
        self.assertEqual(kept, {"a": "Yes, six years."})

    def test_an_answer_the_checker_skips_is_rejected(self):
        verdicts = [checker.Verdict(key="a", supported=True, unsupported_claims=[])]
        self.assertEqual(checker.rejected(verdicts, {"a": "1", "b": "2"}), ["b"])
        contradicting = [checker.Verdict(key="a", supported=True, unsupported_claims=["made up"])]
        self.assertEqual(checker.rejected(contradicting, {"a": "1"}), ["a"])

    def test_the_applier_reads_the_page_when_there_are_no_published_questions(self):
        saved = {}

        class Tool:
            def __init__(self, name, reply):
                self.name, self.reply = name, reply

            async def ainvoke(self, arguments):
                saved[self.name] = arguments
                return [{"text": json.dumps(self.reply)}]

        tools = {n: Tool(n, r) for n, r in {"start_draft": {"supported": False}, "get_job": {"url": "https://x"},
                                            "save_form": {}, "get_draft": {"status": "draft", "fields": []}}.items()}

        async def read_form(url):
            return {"status": "read", "fields": [{"key": "q"}]}

        async def blocked(url):
            return {"status": "bot check", "fields": []}

        job = {"id": "j"}
        self.assertEqual(asyncio.run(applier.prepare(tools, None, {}, job, read_form))["status"], "draft")
        self.assertEqual(saved["save_form"]["questions"], [{"key": "q"}])
        self.assertIsNone(asyncio.run(applier.prepare(tools, None, {}, job, blocked)))
        self.assertEqual(job["form"], "bot check")

    def run_graph(self, prepare, found):
        calls = []
        job = {"id": "1", "title": "Head of Product", "company": "Acme", "location": "London", "source": "greenhouse"}
        form = [field("q", "List your payments experience")]

        class Tool:
            def __init__(self, name):
                self.name = name

            async def ainvoke(self, args):
                calls.append(self.name)
                answer = {"search_jobs": job if found else None, "get_job": {"description": "advert"},
                          "save_score": "saved", "start_draft": {"supported": True}, "save_draft": {},
                          "mark_ready": "ready",
                          "get_draft": {"status": "draft", "fields": form, "missing": []}}[self.name]
                return [] if answer is None else [{"text": json.dumps(answer)}]

        class Model:
            def with_structured_output(self, schema):
                reply = {
                    finder.Plan: finder.Plan(searches=["head of product"], titles=[], places=["London"], prepare=prepare),
                    matcher.Judgement: matcher.Judgement(role=10, skills=8, matches="m", gaps="g"),
                    applier.Answers: applier.Answers(answers=[applier.Answer(
                        key="q", answer="I led payments.", evidence="led payments product")]),
                    checker.Review: checker.Review(verdicts=[checker.Verdict(key="q", supported=True, unsupported_claims=[])]),
                }[schema]

                class Replies:
                    async def ainvoke(self, _):
                        return reply

                return Replies()

        names = {n for tools in coordinator.TOOLS.values() for n in tools}
        graph = coordinator.build({n: Tool(n) for n in names}, Model(), say=lambda _: None)
        final = asyncio.run(graph.ainvoke(
            {"request": "r", "profile": {"resume": "Led payments product.", "details": {}}}))
        return final, calls

    def test_a_full_run_ends_with_a_ready_draft(self):
        final, calls = self.run_graph(prepare=1, found=True)
        self.assertEqual([d["status"] for d in final["drafts"]], ["ready"])
        self.assertIn("nothing has been sent", final["report"])
        self.assertIn("mark_ready", calls)

    def test_no_drafts_unless_asked(self):
        _, calls = self.run_graph(prepare=0, found=True)
        self.assertNotIn("start_draft", calls)

    def test_nothing_found_widens_once_then_stops(self):
        final, _ = self.run_graph(prepare=1, found=False)
        self.assertTrue(final["widened"])
        self.assertEqual(final["report"], "No jobs found.")

    def test_no_agent_has_a_sending_tool(self):
        for names in coordinator.TOOLS.values():
            self.assertFalse([n for n in names if "submit" in n or "apply" in n or "send" in n])
        self.assertNotIn("mark_ready", coordinator.TOOLS["applier"])


if __name__ == "__main__":
    unittest.main()
