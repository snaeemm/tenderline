"""Document processing and reviewer actions (shared by the API and tests)."""
from __future__ import annotations

import hashlib
import json
import logging
import os
import shutil
from decimal import Decimal
from pathlib import Path

from . import arithmetic, db
from .config import get_settings
from .extraction import extract_bid
from .review import recompute
from .schemas import FIELD_LABELS, BidExtraction, ExtractedField, FieldStatus, TenderRequirements

log = logging.getLogger("fleet")
ROOT = Path(os.getenv("APP_ROOT", Path(__file__).resolve().parents[2]))
SAMPLES = ROOT / "data" / "samples"
PRECOMPUTED = ROOT / "data" / "precomputed"
UPLOADS = db.DATA_DIR / "uploads"
DEMO_FILES = [("tender", "tender_brief.pdf"), ("bid", "bid_falcon_fleet.pdf"),
              ("bid", "bid_desert_line.pdf"), ("bid", "bid_gulf_axle.pdf")]
MONEY = {"base_price_aed", "vat_amount_aed", "total_price_aed"}
INTS = {"covered_bus_count", "workmanship_warranty_months", "parts_warranty_months", "bid_validity_days",
        "emergency_response_hours"}
SCOPE = {"preventive_maintenance", "emergency_callouts", "spare_parts"}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _precomputed_for(digest: str) -> Path | None:
    for _, name in DEMO_FILES:
        p = SAMPLES / name
        if p.exists() and sha256(p) == digest:
            cand = PRECOMPUTED / f"{p.stem}.json"
            return cand if cand.exists() else None
    return None


def _demo_requirements(digest: str) -> TenderRequirements | None:
    p = SAMPLES / "tender_brief.pdf"
    if p.exists() and sha256(p) == digest:
        cand = PRECOMPUTED / "tender_brief.json"
        if cand.exists():
            req = TenderRequirements.model_validate_json(cand.read_text())
            req.source = "precomputed"
            return req
        return TenderRequirements(source="precomputed")
    return None


def tender_requirements(conn, tender_id: str) -> TenderRequirements:
    r = conn.execute("SELECT requirements_json FROM tenders WHERE id=?", (tender_id,)).fetchone()
    return TenderRequirements.model_validate_json(r[0]) if r and r[0] else TenderRequirements()


def manual_extraction(filename: str, page_count: int, reason: str) -> BidExtraction:
    from .schemas import Issue
    fields = {n: ExtractedField(name=n, label=l, status=FieldStatus.missing) for n, l in FIELD_LABELS.items()}
    ext = BidExtraction(document=filename, page_count=page_count, source="none", prompt_version="-", fields=fields,
                        amounts={}, doc_issues=[Issue(code="MANUAL_REVIEW_REQUIRED", severity="critical", message=reason)])
    return recompute(ext)


def save_upload(tender_id: str, role: str, filename: str, src: Path) -> dict:
    UPLOADS.mkdir(parents=True, exist_ok=True)
    doc_id = db.new_id()
    dest = UPLOADS / f"{doc_id}.pdf"
    shutil.copyfile(src, dest)
    with db.connect() as c:
        c.execute("INSERT INTO documents (id, tender_id, role, filename, path, sha256, status, created_at, updated_at)"
                  " VALUES (?,?,?,?,?,?,?,?,?)",
                  (doc_id, tender_id, role, filename, str(dest), sha256(dest), "queued", db.now(), db.now()))
        db.audit(c, tender_id, "system", "upload", doc_id, new=filename)
    return {"id": doc_id}


def _set(doc_id, **kw):
    sets = ", ".join(f"{k}=?" for k in kw) + ", updated_at=?"
    with db.connect() as c:
        c.execute(f"UPDATE documents SET {sets} WHERE id=?", (*kw.values(), db.now(), doc_id))


def process_document(doc_id: str, mode: str = "auto") -> None:
    """mode: auto (LLM if available, else precomputed demo, else manual) | llm | precomputed."""
    from .llm import ollama_available
    from .pdf_text import extract_pages
    with db.connect() as c:
        doc = db.row(c.execute("SELECT * FROM documents WHERE id=?", (doc_id,)).fetchone())
    _set(doc_id, status="processing", error=None)
    path, digest = Path(doc["path"]), doc["sha256"]
    s = get_settings()
    from .llm import llm_available
    llm_ok = llm_available(s)
    try:
        if doc["role"] == "tender":
            req = None
            if mode in ("auto", "precomputed"):
                req = _demo_requirements(digest)
            if req is None and mode != "precomputed" and llm_ok:
                from .tender import extract_requirements
                req = extract_requirements(path)
            req = req or TenderRequirements(source="default")
            with db.connect() as c:
                c.execute("UPDATE tenders SET requirements_json=? WHERE id=?", (req.model_dump_json(), doc["tender_id"]))
            _set(doc_id, status="done", extraction_json=json.dumps({"requirements": req.model_dump(mode="json")}))
            _recompute_all(doc["tender_id"])
            return
        with db.connect() as c:
            req = tender_requirements(c, doc["tender_id"])
        pre = _precomputed_for(digest)
        error = None
        if mode == "precomputed" or (mode == "auto" and pre is not None):
            if pre is None:
                raise RuntimeError("No precomputed result for this file")
            ext = recompute(BidExtraction.model_validate_json(pre.read_text()), req)
            ext.source = "precomputed"
        elif llm_ok:
            ext = extract_bid(path, requirements=req)
        else:
            pages = extract_pages(path)
            ext = manual_extraction(doc["filename"], len(pages),
                                    "Local model unavailable: no automatic extraction. Enter values manually from the PDF.")
            error = "Ollama not reachable; manual review mode"
        _set(doc_id, status="done", error=error, extraction_json=ext.model_dump_json())
    except Exception as e:  # never leave a document stuck
        log.exception("processing failed for %s", doc_id)
        _set(doc_id, status="failed", error=f"{type(e).__name__}: {e}"[:500])


def _recompute_all(tender_id: str) -> None:
    with db.connect() as c:
        req = tender_requirements(c, tender_id)
        for r in c.execute("SELECT id, extraction_json FROM documents WHERE tender_id=? AND role='bid' AND extraction_json IS NOT NULL",
                           (tender_id,)).fetchall():
            ext = recompute(BidExtraction.model_validate_json(r[1]), req)
            c.execute("UPDATE documents SET extraction_json=? WHERE id=?", (ext.model_dump_json(), r[0]))


def parse_reviewer_value(field: str, value: str | None):
    """Validate a reviewer-entered value with the same deterministic parsers. None = confirmed not stated."""
    if value is None or str(value).strip() == "":
        return None
    v = str(value).strip()
    if field in MONEY:
        d = arithmetic.parse_money(v)
        if d is None:
            raise ValueError("Enter a single AED amount, e.g. 107,000.00")
        return d
    if field == "vat_rate_percent":
        d = arithmetic.parse_percent(v)
        if d is None:
            raise ValueError("Enter a percentage, e.g. 5")
        return d
    if field in INTS:
        if not v.replace(",", "").isdigit():
            raise ValueError("Enter a whole number")
        return int(v.replace(",", ""))
    if field in SCOPE:
        if v.lower() not in ("included", "excluded"):
            raise ValueError("Enter 'included' or 'excluded'")
        return v.lower()
    return v


def _fmt(v):
    return None if v is None else (f"{v}" if not isinstance(v, Decimal) else f"{v:.2f}")


def review_field(doc_id: str, field: str, action: str, reviewer: str, reason: str | None = None,
                 value: str | None = None) -> BidExtraction:
    """action: correct | approve | unapprove | revert. Every change is audit-logged."""
    if field not in FIELD_LABELS:
        raise KeyError(field)
    if not reviewer.strip():
        raise ValueError("Reviewer name is required")
    if action in ("correct", "revert") and not (reason and reason.strip()):
        raise ValueError("A reason is required for corrections")
    with db.connect() as c:
        doc = db.row(c.execute("SELECT * FROM documents WHERE id=?", (doc_id,)).fetchone())
        if not doc or doc["role"] != "bid" or not doc.get("extraction"):
            raise LookupError("Bid not found or not processed")
        ext = BidExtraction.model_validate(doc["extraction"])
        f = ext.fields[field]
        old = _fmt(f.effective)
        if action == "correct":
            f.reviewer_value, f.corrected = parse_reviewer_value(field, value), True
            f.approved = True  # a reviewer-entered value is by definition reviewed
        elif action == "revert":
            f.reviewer_value, f.corrected = None, False
        elif action == "approve":
            if f.status in ("unverified",) and not f.corrected:
                raise ValueError("Unverified values must be corrected (or confirmed) before approval")
            f.approved = True
        elif action == "unapprove":
            f.approved = False
        else:
            raise ValueError(f"Unknown action {action}")
        f.reviewed_by, f.reviewed_at = reviewer, db.now()
        ext = recompute(ext, tender_requirements(c, doc["tender_id"]))
        c.execute("UPDATE documents SET extraction_json=?, updated_at=? WHERE id=?", (ext.model_dump_json(), db.now(), doc_id))
        db.audit(c, doc["tender_id"], reviewer, action, doc_id, field, old, _fmt(ext.fields[field].effective), reason)
    return ext


def approve_verified(doc_id: str, reviewer: str) -> int:
    """Bulk-approve fields whose citation verified and that carry no flags."""
    with db.connect() as c:
        doc = db.row(c.execute("SELECT * FROM documents WHERE id=?", (doc_id,)).fetchone())
        ext = BidExtraction.model_validate(doc["extraction"])
        n = 0
        for f in ext.fields.values():
            if not f.approved and f.status == "found" and f.evidence.citation in ("verified", "wrong_page") and not f.flags:
                f.approved, f.reviewed_by, f.reviewed_at = True, reviewer, db.now()
                n += 1
        c.execute("UPDATE documents SET extraction_json=? WHERE id=?", (ext.model_dump_json(), doc_id))
        db.audit(c, doc["tender_id"], reviewer, "bulk_approve", doc_id, new=f"{n} verified fields",
                 reason="Approved fields with verbatim-verified citations and no flags")
    return n


def create_demo(reset: bool = False) -> str:
    with db.connect() as c:
        existing = c.execute("SELECT id FROM tenders WHERE is_demo=1 ORDER BY created_at DESC").fetchone()
        if existing and not reset:
            return existing[0]
        if existing:
            c.execute("DELETE FROM tenders WHERE is_demo=1")
        tid = db.new_id()
        c.execute("INSERT INTO tenders (id, name, is_demo, created_at) VALUES (?,?,1,?)",
                  (tid, "Demo: Bus Depot Maintenance Package (FBR-DEMO-2026-014, fictional)", db.now()))
    ids = [save_upload(tid, role, name, SAMPLES / name)["id"] for role, name in DEMO_FILES]
    for i in ids:  # precomputed results are instant, so the demo opens fully populated
        process_document(i, mode="auto")
    return tid
