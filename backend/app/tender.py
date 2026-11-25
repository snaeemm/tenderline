"""Read the tender's requirements (bus count, SLA, warranty, VAT) with the same verified-citation pipeline."""
from __future__ import annotations

from pathlib import Path

from langchain_core.runnables import Runnable

from . import arithmetic, citations
from .pdf_text import extract_pages
from .schemas import FieldStatus, LLMTenderExtraction, TenderRequirements

TENDER_TASK = ("This document is the TENDER BRIEF issued by the buyer, not a bid. Extract the buyer's requirements: "
               "total number of buses, maximum emergency response time in hours, minimum workmanship warranty in "
               "months and the VAT rate.")


def extract_requirements(pdf_path: str | Path, chain: Runnable | None = None) -> TenderRequirements:
    from .extraction import _sub_chain, render_document
    pages = extract_pages(pdf_path)
    if chain is None:
        from .llm import get_chat_model
        chain = _sub_chain(get_chat_model(), LLMTenderExtraction, TENDER_TASK, "tender_extraction")
    raw = chain.invoke({"document": render_document(pages), "document_name": Path(pdf_path).name})
    raw = raw if isinstance(raw, LLMTenderExtraction) else LLMTenderExtraction.model_validate(raw)
    req = TenderRequirements(source="llm")
    for name in LLMTenderExtraction.model_fields:
        rf = getattr(raw, name)
        if not rf.value:
            continue
        ev = citations.verify_excerpt(rf.excerpt, rf.page, pages)
        if ev.citation in ("not_found", "none") or not citations.value_in_excerpt(
                "".join(c for c in rf.value if c.isdigit() or c == "."), rf.excerpt):
            continue  # unverified -> keep default, reviewer can see source=default for that field
        val = arithmetic.parse_percent(rf.value) if name == "vat_rate_percent" else (
            int(n) if (n := "".join(c for c in rf.value.split()[0] if c.isdigit())) else None)
        if val is not None:
            setattr(req, name, val)
            req.evidence[name] = ev
    return req
