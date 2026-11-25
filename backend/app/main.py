"""Fleet Bid Review API (FastAPI). Portfolio prototype; fictional data; not affiliated with Dubai RTA."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
import os
import tempfile
from pathlib import Path

from fastapi import BackgroundTasks, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, PlainTextResponse, Response
from pydantic import BaseModel, Field

from . import comparison, db, evidence, services
from .config import get_settings
from .llm import ollama_available
from .schemas import BidExtraction, TenderRequirements

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_app):
    db.init()
    with db.connect() as c:  # anything mid-flight when the process died is marked, not silently stuck
        c.execute("UPDATE documents SET status='failed', error='Interrupted by restart; click Retry' "
                  "WHERE status IN ('queued','processing')")
    yield


app = FastAPI(lifespan=lifespan, title="Fleet Bid Review API", version="0.2.0",
              description="Portfolio prototype. Fictional data. Not commissioned, endorsed or used by Dubai RTA.")
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:3000").split(","),
                   allow_methods=["*"], allow_headers=["*"])
MAX_UPLOAD = 15 * 1024 * 1024


# ------------------------------------------------------------------ helpers

def _doc(doc_id: str) -> dict:
    with db.connect() as c:
        d = db.row(c.execute("SELECT * FROM documents WHERE id=?", (doc_id,)).fetchone())
    if not d:
        raise HTTPException(404, "Document not found")
    return d


def _tender(tid: str) -> dict:
    with db.connect() as c:
        t = db.row(c.execute("SELECT * FROM tenders WHERE id=?", (tid,)).fetchone())
        if not t:
            raise HTTPException(404, "Tender not found")
        t["documents"] = [db.row(r) for r in c.execute(
            "SELECT id, role, filename, status, error, created_at, updated_at, extraction_json FROM documents "
            "WHERE tender_id=? ORDER BY role DESC, created_at", (tid,)).fetchall()]
    for d in t["documents"]:
        ext = d.pop("extraction", None) or {}
        d["source"] = ext.get("source")
        d["model"] = ext.get("model")
        d["latency_ms"] = ext.get("latency_ms")
        d["issue_count"] = len(ext.get("issues", []))
        d["supplier"] = ((ext.get("fields") or {}).get("supplier_name") or {}).get("effective")
    return t


def _bids(tid: str) -> list[tuple[dict, BidExtraction]]:
    with db.connect() as c:
        rows = [db.row(r) for r in c.execute(
            "SELECT * FROM documents WHERE tender_id=? AND role='bid' AND status='done' ORDER BY created_at", (tid,))]
    return [(r, BidExtraction.model_validate(r["extraction"])) for r in rows]


def _req(tid: str) -> TenderRequirements:
    with db.connect() as c:
        return services.tender_requirements(c, tid)


# ------------------------------------------------------------------ system

@app.get("/api/health")
def health():
    s = get_settings()
    from .llm import llm_available
    model = {"ollama": s.ollama_model, "bedrock": s.bedrock_model_id}.get(s.llm_provider, "none")
    return {"status": "ok", "llm_provider": s.llm_provider, "model": model, "llm_available": llm_available(s)}


# ------------------------------------------------------------------ tenders & documents

class TenderIn(BaseModel):
    name: str = Field(min_length=3, max_length=200)


@app.get("/api/tenders")
def list_tenders():
    with db.connect() as c:
        return [db.row(r) | {"document_count": r["n"]} for r in c.execute(
            "SELECT t.id, t.name, t.is_demo, t.created_at, COUNT(d.id) AS n FROM tenders t "
            "LEFT JOIN documents d ON d.tender_id=t.id GROUP BY t.id ORDER BY t.created_at DESC")]


@app.post("/api/tenders", status_code=201)
def create_tender(body: TenderIn):
    tid = db.new_id()
    with db.connect() as c:
        c.execute("INSERT INTO tenders (id, name, created_at) VALUES (?,?,?)", (tid, body.name, db.now()))
        db.audit(c, tid, "system", "create_tender", new=body.name)
    return _tender(tid)


@app.post("/api/demo")
def open_demo(reset: bool = False):
    return _tender(services.create_demo(reset=reset))


@app.get("/api/tenders/{tid}")
def get_tender(tid: str):
    return _tender(tid)


@app.delete("/api/tenders/{tid}", status_code=204)
def delete_tender(tid: str):
    with db.connect() as c:
        c.execute("DELETE FROM tenders WHERE id=?", (tid,))
        c.execute("DELETE FROM audit_log WHERE tender_id=?", (tid,))
        c.execute("DELETE FROM briefs WHERE tender_id=?", (tid,))
    return Response(status_code=204)


@app.post("/api/tenders/{tid}/documents", status_code=202)
async def upload(tid: str, background: BackgroundTasks, role: str = Form(...), file: UploadFile = File(...)):
    t = _tender(tid)
    if role not in ("tender", "bid"):
        raise HTTPException(422, "role must be 'tender' or 'bid'")
    if role == "tender" and any(d["role"] == "tender" for d in t["documents"]):
        raise HTTPException(409, "This workspace already has a tender brief")
    if role == "bid" and sum(d["role"] == "bid" for d in t["documents"]) >= 6:
        raise HTTPException(409, "Maximum of 6 bids per workspace")
    data = await file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "PDF larger than 15 MB")
    if not data.startswith(b"%PDF"):
        raise HTTPException(415, "Only PDF files are accepted")
    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tmp:
        tmp.write(data)
    try:
        d = services.save_upload(tid, role, Path(file.filename or "upload.pdf").name, Path(tmp.name))
    finally:
        os.unlink(tmp.name)
    from . import cloud
    if not cloud.run_async("process", doc_id=d["id"]):
        background.add_task(services.process_document, d["id"])
    return _doc(d["id"]) | {"extraction": None}


@app.post("/api/documents/{doc_id}/reprocess", status_code=202)
def reprocess(doc_id: str, background: BackgroundTasks, mode: str = "llm"):
    if mode not in ("auto", "llm", "precomputed"):
        raise HTTPException(422, "bad mode")
    d = _doc(doc_id)
    if d["status"] in ("queued", "processing"):
        raise HTTPException(409, "Already processing")
    if mode == "llm" and not health()["llm_available"]:
        raise HTTPException(503, "Local model (Ollama) is not reachable. Start it with `ollama serve`.")
    services._set(doc_id, status="queued", error=None)
    from . import cloud
    if not cloud.run_async("process", doc_id=doc_id, mode=mode):
        background.add_task(services.process_document, doc_id, mode)
    with db.connect() as c:
        db.audit(c, d["tender_id"], "system", "reprocess", doc_id, new=mode)
    return {"id": doc_id, "status": "queued"}


@app.delete("/api/documents/{doc_id}", status_code=204)
def delete_document(doc_id: str):
    d = _doc(doc_id)
    with db.connect() as c:
        c.execute("DELETE FROM documents WHERE id=?", (doc_id,))
        db.audit(c, d["tender_id"], "system", "delete_document", doc_id, old=d["filename"])
    return Response(status_code=204)


@app.get("/api/documents/{doc_id}")
def get_document(doc_id: str):
    d = _doc(doc_id)
    d.pop("path", None)
    return d


@app.get("/api/documents/{doc_id}/file")
def get_file(doc_id: str):
    d = _doc(doc_id)
    return FileResponse(d["path"], media_type="application/pdf", filename=d["filename"])


@app.get("/api/documents/{doc_id}/pages/{page}.png")
def page_png(doc_id: str, page: int):
    d = _doc(doc_id)
    try:
        png = evidence.render_page_png(d["path"], page)
    except IndexError:
        raise HTTPException(404, "No such page")
    return Response(png, media_type="image/png", headers={"Cache-Control": "public, max-age=86400"})


@app.get("/api/documents/{doc_id}/highlight")
def highlight(doc_id: str, page: int, excerpt: str):
    d = _doc(doc_id)
    return evidence.find_boxes(d["path"], page, excerpt)


# ------------------------------------------------------------------ review

class ReviewIn(BaseModel):
    action: str = Field(pattern="^(correct|approve|unapprove|revert)$")
    reviewer: str = Field(min_length=1, max_length=80)
    reason: str | None = Field(None, max_length=1000)
    value: str | None = Field(None, max_length=500)


@app.patch("/api/documents/{doc_id}/fields/{field}")
def review(doc_id: str, field: str, body: ReviewIn):
    try:
        ext = services.review_field(doc_id, field, body.action, body.reviewer, body.reason, body.value)
    except KeyError:
        raise HTTPException(404, f"Unknown field {field}")
    except LookupError as e:
        raise HTTPException(404, str(e))
    except ValueError as e:
        raise HTTPException(422, str(e))
    return ext.model_dump(mode="json")


class ReviewerIn(BaseModel):
    reviewer: str = Field(min_length=1, max_length=80)


@app.post("/api/documents/{doc_id}/approve-verified")
def approve_verified(doc_id: str, body: ReviewerIn):
    return {"approved": services.approve_verified(doc_id, body.reviewer)}


@app.get("/api/tenders/{tid}/comparison")
def get_comparison(tid: str):
    _tender(tid)
    return comparison.build_matrix(_bids(tid), _req(tid))


@app.get("/api/tenders/{tid}/review-queue")
def review_queue(tid: str):
    """Everything a reviewer must look at, most severe first."""
    sev = {"critical": 0, "warning": 1, "info": 2}
    items = []
    for doc, ext in _bids(tid):
        supplier = ext.fields["supplier_name"].effective or doc["filename"]
        unverified = {i.field for i in ext.issues if i.code == "UNVERIFIED_VALUE"}
        for i in ext.issues:
            if i.code == "AMOUNT_MISSING" and i.field in unverified:
                continue  # same problem as the unverified value; show it once
            f = ext.fields.get(i.field) if i.field else None
            items.append({"document_id": doc["id"], "supplier": supplier, "code": i.code, "severity": i.severity,
                          "message": i.message, "field": i.field, "page": i.page or (f.evidence.page if f else None),
                          "resolved": bool(f and f.corrected)})
        pending = [f.name for f in ext.fields.values() if not f.approved]
        if pending:
            items.append({"document_id": doc["id"], "supplier": supplier, "code": "FACTS_NOT_APPROVED", "severity": "info",
                          "message": f"{len(pending)} of {len(ext.fields)} facts not yet approved for the brief.",
                          "field": None, "page": None, "resolved": False})
    items.sort(key=lambda x: (x["resolved"], sev[x["severity"]], x["supplier"]))
    return items


@app.get("/api/tenders/{tid}/audit")
def audit_log(tid: str, limit: int = 200):
    with db.connect() as c:
        return [db.row(r) for r in c.execute(
            "SELECT a.*, d.filename FROM audit_log a LEFT JOIN documents d ON d.id=a.document_id "
            "WHERE a.tender_id=? ORDER BY a.id DESC LIMIT ?", (tid, limit))]


@app.get("/api/tenders/{tid}/export/comparison.csv", response_class=PlainTextResponse)
def export_csv(tid: str):
    from .export import comparison_csv
    return PlainTextResponse(comparison_csv(comparison.build_matrix(_bids(tid), _req(tid))), media_type="text/csv",
                             headers={"Content-Disposition": f'attachment; filename="comparison-{tid}.csv"'})


# ------------------------------------------------------------------ brief (Phase 4)

@app.post("/api/tenders/{tid}/brief/generate")
def generate_brief(tid: str, use_llm: bool = True):
    import json
    from . import brief as brief_mod
    from .llm import get_chat_model
    llm = get_chat_model() if (use_llm and health()["llm_available"]) else None
    try:
        b = brief_mod.generate(_bids(tid), _req(tid), llm)
    except ValueError as e:
        raise HTTPException(422, str(e))
    except Exception as e:  # model provider refused or timed out: keep the app usable
        logging.getLogger(__name__).warning("brief model call failed: %s", e)
        raise HTTPException(503, "The AI model is unavailable right now. Use the template instead; it is built from the same approved facts.")
    with db.connect() as c:
        c.execute("INSERT OR REPLACE INTO briefs (tender_id, summary_md, clarifications_json, facts_json, source, generated_at, updated_at)"
                  " VALUES (?,?,?,?,?,?,?)", (tid, b["summary_md"], json.dumps(b["clarifications"]), json.dumps(b["facts"]),
                                              b["source"], db.now(), db.now()))
        db.audit(c, tid, "system", "generate_brief", new=f"{b['source']} {b['prompt_version']}")
    return get_brief(tid) | {"unsupported_numbers": b["unsupported_numbers"]}


@app.get("/api/tenders/{tid}/brief")
def get_brief(tid: str):
    with db.connect() as c:
        b = db.row(c.execute("SELECT * FROM briefs WHERE tender_id=?", (tid,)).fetchone())
    if not b:
        raise HTTPException(404, "No brief generated yet")
    return b


class BriefEdit(BaseModel):
    reviewer: str = Field(min_length=1, max_length=80)
    summary_md: str = Field(max_length=50000)
    clarifications: list[dict]


@app.put("/api/tenders/{tid}/brief")
def edit_brief(tid: str, body: BriefEdit):
    import json
    get_brief(tid)
    with db.connect() as c:
        c.execute("UPDATE briefs SET summary_md=?, clarifications_json=?, updated_at=? WHERE tender_id=?",
                  (body.summary_md, json.dumps(body.clarifications), db.now(), tid))
        db.audit(c, tid, body.reviewer, "edit_brief", reason="Reviewer edited brief text")
    return get_brief(tid)


@app.get("/api/tenders/{tid}/export/brief.md", response_class=PlainTextResponse)
def export_brief(tid: str):
    from .export import brief_markdown
    t, b = _tender(tid), get_brief(tid)
    md = brief_markdown(t, _req(tid).model_dump(mode="json"), comparison.build_matrix(_bids(tid), _req(tid)), b,
                        audit_log(tid, 1000))
    return PlainTextResponse(md, media_type="text/markdown",
                             headers={"Content-Disposition": f'attachment; filename="bid-review-brief-{tid}.md"'})


# ------------------------------------------------------------------ ask (Phase 6)

class AskIn(BaseModel):
    question: str = Field(min_length=5, max_length=500)


@app.post("/api/tenders/{tid}/ask")
def ask_bids(tid: str, body: AskIn):
    from . import retrieval
    _tender(tid)
    if not health()["llm_available"]:
        raise HTTPException(503, "Question answering needs the local model (Ollama) and embeddings. Use the comparison matrix while it is offline.")
    try:
        return retrieval.ask(tid, body.question)
    except ValueError as e:
        raise HTTPException(422, str(e))
    except Exception as e:  # embeddings/model refused (e.g. account not yet verified)
        logging.getLogger(__name__).warning("ask failed: %s", e)
        raise HTTPException(503, "Question answering is unavailable right now (the AI service refused the request). The comparison and evidence views still work.")


# Optional: serve the static frontend from this app (used on AWS when CloudFront is unavailable,
# e.g. before account verification). Mounted last so every /api route wins.
_static = Path(os.getenv("APP_ROOT", Path(__file__).resolve().parents[2])) / "static"
if (_static / "index.html").exists():
    from fastapi.staticfiles import StaticFiles
    app.mount("/", StaticFiles(directory=_static, html=True), name="site")
