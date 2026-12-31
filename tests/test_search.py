import json
import tempfile
import unittest
from pathlib import Path

try:
    import numpy as np
    from job_agent.search.semantic import JobRetriever, chunks, index
except ImportError:  # the semantic packages live in .venv
    np = None


class Words:
    """A stand-in model: one direction for payments, another for everything else."""

    def embed_query(self, text):
        return [1.0, 0.0] if "payments" in text else [0.0, 1.0]

    def embed_documents(self, texts):
        return [self.embed_query(t) for t in texts]


@unittest.skipIf(np is None, "semantic packages not installed")
class Semantic(unittest.TestCase):
    JOBS = [{"id": "a", "title": "PM", "company": "X", "description": "payments " * 300},
            {"id": "b", "title": "Chef", "company": "Y", "description": "cooking"}]

    def test_long_adverts_are_split_and_keep_the_title(self):
        pieces = chunks(self.JOBS[0])
        self.assertGreater(len(pieces), 1)
        self.assertTrue(all(p.startswith("PM at X.") and len(p) < 800 for p in pieces))

    def test_only_changed_jobs_are_embedded_and_search_finds_them(self):
        with tempfile.TemporaryDirectory() as folder:
            store = Path(folder) / "v.npz"
            self.assertEqual(index(self.JOBS, Words(), store), 2)
            self.assertEqual(index(self.JOBS, Words(), store), 0)
            changed = [self.JOBS[0], {**self.JOBS[1], "description": "baking"}]
            self.assertEqual(index(changed, Words(), store), 1)
            found = JobRetriever(model=Words(), store=store).invoke("payments")
            self.assertEqual([d.metadata["id"] for d in found], ["a"])

    def test_says_which_sentence_matched(self):
        job = {"id": "c", "title": "PM", "company": "X",
               "description": "We are a friendly team with a nice office. You will own the payments roadmap for us."}
        with tempfile.TemporaryDirectory() as folder:
            store, snapshot = Path(folder) / "v.npz", Path(folder) / "s.json"
            index([job], Words(), store)
            snapshot.write_text(json.dumps({"jobs": [job]}))
            found = JobRetriever(model=Words(), store=store, snapshot=snapshot).invoke("payments")
            self.assertEqual(found[0].metadata["why"], "You will own the payments roadmap for us.")
