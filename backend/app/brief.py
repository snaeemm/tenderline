"""Review brief generation from reviewer-approved facts only.

LCEL: RunnableParallel(summary=SUMMARY_PROMPT | llm | StrOutputParser(),
                       clarifications=CLARIFICATION_PROMPT | llm | StrOutputParser()  (batched per supplier))
Falls back to a deterministic template when no model is available (labelled source="template").
"""
from __future__ import annotations

import json
import re
from decimal import Decimal

from langchain_core.output_parsers import StrOutputParser

from .comparison import assess
from .prompts.brief import BRIEF_PROMPT_VERSION, CLARIFICATION_PROMPT, SUMMARY_PROMPT
from .schemas import BidExtraction, TenderRequirements


MONEY = {"base_price_aed", "vat_amount_aed", "total_price_aed"}
INTERNAL_ONLY = {"EMBEDDED_INSTRUCTIONS", "UNVERIFIED_VALUE"}  # reviewer matters, not supplier questions


def _fmt(v, field: str | None = None):
    if v is None:
        return "not stated"
    if isinstance(v, Decimal) or field in MONEY:
        try:
            return f"{Decimal(str(v)):,.2f}"
        except Exception:
            return str(v)
    return str(v)


def collect_facts(bids: list[tuple[dict, BidExtraction]]) -> list[dict]:
    """The ONLY data the brief chain sees. Unapproved fields contribute their name, never their value."""
    out = []
    for doc, ext in bids:
        approved = {f.name for f in ext.fields.values() if f.approved}
        facts = [{"field": f.label, "value": _fmt(f.effective, f.name), "page": f.evidence.page,
                  "source": "reviewer correction" if f.corrected else "bid document",
                  "excerpt": f.evidence.excerpt if not f.corrected else None}
                 for f in ext.fields.values() if f.approved]
        pending = [f.label for f in ext.fields.values() if not f.approved]
        # system findings are only passed on when their field has been approved (or is document-level)
        relevant = [i for i in ext.issues if i.field is None or i.field in approved]
        issues = [i.message for i in relevant]
        supplier_qs = [i.message for i in relevant if i.code not in INTERNAL_ONLY]
        a = ext.amounts.get("total")
        calc = {"calculated_vat": _fmt(ext.amounts["vat"].calculated), "calculated_total": _fmt(a.calculated)} \
            if a and {"base_price_aed", "vat_rate_percent"} <= approved else {}
        out.append({"document_id": doc["id"], "filename": doc["filename"],
                    "supplier": _fmt(ext.fields["supplier_name"].effective) if "supplier_name" in approved else doc["filename"],
                    "comparability": assess(ext)["label"] if approved else "pending review",
                    "approved_facts": facts, "system_calculations": calc, "findings": issues, "supplier_questions": supplier_qs,
                    "pending_review": pending})
    return out


def _req_text(req: TenderRequirements) -> str:
    return (f"Fleet: {req.bus_count} buses; required scope: {', '.join(s.replace('_', ' ') for s in req.required_scope)}; "
            f"emergency response <= {req.emergency_response_hours}h; workmanship warranty >= "
            f"{req.min_workmanship_warranty_months} months; VAT {req.vat_rate_percent}%.")


def unsupported_numbers(text: str, facts: list[dict], req: TenderRequirements) -> list[str]:
    """AED-like figures in generated text that do not appear in the approved facts (hallucination guard)."""
    allowed = set(re.findall(r"\d[\d,]*\.?\d*", json.dumps(facts) + _req_text(req)))
    allowed = {a.replace(",", "").rstrip(".") for a in allowed}
    found = re.findall(r"\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b|\b\d{4,}(?:\.\d+)?\b", text)
    return sorted({n for n in found if n.replace(",", "").rstrip(".") not in allowed
                   and n.replace(",", "").split(".")[0] not in allowed and not re.fullmatch(r"20\d\d", n)})


UNIT_RX = re.compile(r"\b(\d+)\s*[- ]?\s*(hours?|hrs?|h|months?|days?)\b", re.I)


def unsupported_claims(text: str, facts: list[dict]) -> list[str]:
    """Durations attributed to a supplier must match one of THAT supplier's approved fact values.

    Lines are attributed to the supplier whose name or filename they mention, else to the most
    recent supplier heading above them. Catches e.g. a response time stated for a supplier whose
    response-time fact is still pending review.
    """
    keys = [(b, {b["supplier"].lower(), b["filename"].lower()}) for b in facts]
    current, out = None, []
    for line in text.splitlines():
        low = line.lower()
        hits = [b for b, ks in keys if any(k in low for k in ks)]
        if len(hits) == 1:
            current = hits[0]
        elif len(hits) > 1:
            current = None  # cross-supplier line: cannot attribute safely
        if current is None:
            continue
        values = " ".join([str(f["value"]) for f in current["approved_facts"]] + current.get("findings", []))
        allowed = {re.sub(r"[,]|\.\d+$", "", x) for x in re.findall(r"\d[\d,]*(?:\.\d+)?", values)}
        for n, unit in UNIT_RX.findall(line):
            if n not in allowed:
                out.append(f"{current['supplier']}: '{n} {unit}' is not among this supplier's approved facts")
    return sorted(set(out))


def template_brief(facts: list[dict], req: TenderRequirements) -> tuple[str, list[dict]]:
    lines = ["## Overview", f"Requirements: {_req_text(req)}", "",
             "## Like-for-like comparability"]
    lines += [f"- **{b['supplier']}**: {b['comparability']}" for b in facts]
    lines += ["", "## Key findings per supplier"]
    for b in facts:
        lines.append(f"### {b['supplier']}")
        lines += [f"- {f['field']}: {f['value']}" + (f" ({b['filename']} p.{f['page']})" if f["page"] else "")
                  + (" - reviewer correction" if f["source"] == "reviewer correction" else "") for f in b["approved_facts"]]
        if b["system_calculations"]:
            lines.append(f"- System calculation: VAT {b['system_calculations']['calculated_vat']}, "
                         f"total {b['system_calculations']['calculated_total']}")
        if b["pending_review"]:
            lines.append(f"- Pending review (not used): {', '.join(b['pending_review'])}")
    lines += ["", "## Open points requiring clarification"]
    for b in facts:
        lines += [f"- {b['supplier']}: {m}" for m in b["findings"]] or []
    clar = []
    for b in facts:
        if not b["supplier_questions"]:
            continue
        qs = "\n".join(f"{i}. {m} Please confirm or clarify." for i, m in enumerate(b["supplier_questions"], 1))
        clar.append({"document_id": b["document_id"], "supplier": b["supplier"],
                     "body": f"Subject: Clarification request - {b['filename']}\n\nDear {b['supplier']},\n\n"
                             f"Please clarify the following points in your bid:\n\n{qs}\n\n"
                             f"Regards,\n[Reviewer name], Procurement Review Team"})
    return "\n".join(lines), clar


def generate(bids, req: TenderRequirements, llm=None) -> dict:
    facts = collect_facts(bids)
    if not any(b["approved_facts"] for b in facts):
        raise ValueError("No approved facts yet. Approve or correct facts in the review before generating a brief.")
    if llm is None:
        md, clar = template_brief(facts, req)
        source = "template"
    else:
        summary_chain = (SUMMARY_PROMPT | llm | StrOutputParser()).with_config(run_name="brief_summary",
                                                                              tags=[BRIEF_PROMPT_VERSION])
        clar_chain = (CLARIFICATION_PROMPT | llm | StrOutputParser()).with_config(run_name="brief_clarification")
        md = summary_chain.invoke({"requirements": _req_text(req), "facts": json.dumps(facts, indent=1)})
        need = [b for b in facts if b["supplier_questions"]]
        bodies = clar_chain.batch([{"supplier": b["supplier"], "open_points": "\n".join(f"- {m}" for m in b["supplier_questions"]),
                                    "facts": json.dumps(b["approved_facts"], indent=1)} for b in need])
        clar = [{"document_id": b["document_id"], "supplier": b["supplier"], "body": body} for b, body in zip(need, bodies)]
        source = "llm"
    warnings = unsupported_numbers(md + " ".join(c["body"] for c in clar), facts, req) + unsupported_claims(md, facts)
    return {"summary_md": md, "clarifications": clar, "facts": facts, "source": source,
            "prompt_version": BRIEF_PROMPT_VERSION, "unsupported_numbers": warnings}
