"""Search job adverts by meaning, with a small model that runs on this computer.

    .venv/bin/python -m job_agent.semantic index   # embed new and changed jobs
    .venv/bin/python -m job_agent.semantic serve   # answer searches on 127.0.0.1:3002

Needs the packages in requirements-semantic.txt. No API key.
"""
import hashlib
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

import numpy as np
from langchain_core.documents import Document
from langchain_core.retrievers import BaseRetriever
from langchain_text_splitters import RecursiveCharacterTextSplitter

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "models" / "all-MiniLM-L6-v2"
SNAPSHOT = ROOT / "web" / "data" / "jobs-snapshot.json"
VECTORS = ROOT / "output" / "vectors.npz"
PORT = 3002
FLOOR = 0.25  # below this similarity a job is not really about the search

# The model reads about 256 word pieces at a time, so adverts are cut to fit.
SPLITTER = RecursiveCharacterTextSplitter(chunk_size=700, chunk_overlap=100)


def embeddings():
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    import torch
    from langchain_huggingface import HuggingFaceEmbeddings

    return HuggingFaceEmbeddings(
        model_name=str(MODEL),
        model_kwargs={"device": "mps" if torch.backends.mps.is_available() else "cpu"},
        encode_kwargs={"normalize_embeddings": True, "batch_size": 128},
    )


def chunks(job: dict) -> list[str]:
    """Every piece starts with the title, so it is never read without its context."""
    heading = f"{job['title']} at {job['company']}."
    return [f"{heading} {piece}" for piece in SPLITTER.split_text(job.get("description") or "") or [""]]


def index(jobs: list[dict], model, store: Path = VECTORS) -> int:
    """Embed jobs that are new or have changed. Returns how many were embedded."""
    old = {}
    if store.exists():
        saved = np.load(store)
        for row, (job_id, key) in enumerate(zip(saved["ids"], saved["keys"])):
            old.setdefault((str(job_id), str(key)), []).append(row)

    ids, keys, parts, texts, embedded = [], [], [], [], 0
    for job in jobs:
        pieces = chunks(job)
        key = hashlib.sha1("\n".join(pieces).encode()).hexdigest()[:16]
        rows = old.get((job["id"], key))
        count = len(rows) if rows else len(pieces)
        if rows:
            parts.append(saved["vectors"][rows])
        else:
            parts.append(None)
            texts += pieces
            embedded += 1
        ids += [job["id"]] * count
        keys += [key] * count

    new = np.asarray(model.embed_documents(texts), dtype=np.float32) if texts else None
    at = 0
    for i, job in enumerate(jobs):
        if parts[i] is None:
            size = len(chunks(job))
            parts[i] = new[at:at + size]
            at += size

    store.parent.mkdir(parents=True, exist_ok=True)
    partial = store.with_name("vectors.tmp.npz")
    np.savez(partial, ids=np.array(ids), keys=np.array(keys), vectors=np.concatenate(parts))
    partial.replace(store)
    return embedded


class JobRetriever(BaseRetriever):
    """A LangChain retriever over the job vectors, so agents can use it too."""

    model: Any
    store: Path = VECTORS
    k: int = 200
    loaded: float = 0
    ids: Any = None
    vectors: Any = None

    def _load(self):
        changed = self.store.stat().st_mtime  # picks up a refresh without restarting
        if changed != self.loaded:
            saved = np.load(self.store)
            self.ids, self.vectors, self.loaded = saved["ids"], saved["vectors"], changed

    def _get_relevant_documents(self, query: str, *, run_manager=None) -> list[Document]:
        self._load()
        scores = self.vectors @ np.asarray(self.model.embed_query(query), dtype=np.float32)
        found = {}
        for row in np.argsort(-scores):  # a job scores as well as its best piece
            if scores[row] < FLOOR or len(found) >= self.k:
                break
            found.setdefault(str(self.ids[row]), float(scores[row]))
        return [Document(page_content="", metadata={"id": i, "score": round(s, 3)}) for i, s in found.items()]


def serve(retriever: JobRetriever):
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            url = urlparse(self.path)
            query = parse_qs(url.query).get("q", [""])[0].strip()
            # Only this computer's own programs, not web pages that point a name at 127.0.0.1.
            if url.path != "/search" or not query or self.headers.get("Host") != f"127.0.0.1:{PORT}":
                self.send_error(404)
                return
            body = json.dumps([d.metadata for d in retriever.invoke(query)]).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):  # searches are not logged
            pass

    print(f"semantic search on http://127.0.0.1:{PORT}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()


def main() -> None:
    command = sys.argv[1] if len(sys.argv) > 1 else ""
    if command == "index":
        jobs = json.loads(SNAPSHOT.read_text())["jobs"]
        print(f"{index(jobs, embeddings())} of {len(jobs)} jobs embedded")
    elif command == "serve":
        serve(JobRetriever(model=embeddings()))
    else:
        sys.exit("use: index or serve")


if __name__ == "__main__":
    main()
