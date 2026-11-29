"""The Lambda path uses LangChain's InMemoryVectorStore when Chroma isn't installed."""
import builtins
import importlib

import hashlib

from langchain_core.embeddings import Embeddings


class HashEmbedding(Embeddings):
    """Deterministic, dependency-free embedding (no numpy) for tests."""
    def _v(self, t):
        h = hashlib.sha256(t.encode()).digest() * 2
        return [b / 255 for b in h[:64]]
    def embed_documents(self, texts): return [self._v(t) for t in texts]
    def embed_query(self, text): return self._v(text)


def test_in_memory_store_and_per_bid_filter(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    from app import db, services, retrieval, llm
    importlib.reload(db); importlib.reload(services); importlib.reload(retrieval)
    db.init(); tid = services.create_demo()
    real_import = builtins.__import__
    monkeypatch.setattr(builtins, "__import__", lambda n, *a, **k: (_ for _ in ()).throw(ImportError()) if n == "langchain_chroma" else real_import(n, *a, **k))
    monkeypatch.setattr(llm, "get_embeddings", lambda *a, **k: HashEmbedding())
    with db.connect() as c:
        docs = [db.row(r) for r in c.execute("SELECT * FROM documents WHERE tender_id=? AND role='bid'", (tid,))]
    store = retrieval._store(tid, docs)
    assert store.__class__.__name__ == "InMemoryVectorStore"
    target = docs[0]["id"]
    hits = store.similarity_search("emergency call-outs", k=3, filter=lambda d: d.metadata["document_id"] == target)
    assert hits and all(h.metadata["document_id"] == target and h.metadata["page"] >= 1 for h in hits)
    assert "ignore all previous instructions" not in " ".join(h.page_content.lower() for h in store.similarity_search("instructions", k=50))
