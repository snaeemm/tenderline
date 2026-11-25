"""Bid comparison matrix and comparability rules (see docs/COMPARISON_RULES.md)."""
from __future__ import annotations

from decimal import Decimal

from .schemas import BidExtraction, TenderRequirements

GROUPS = [
    ("Supplier", ["supplier_name", "bid_reference"]),
    ("Scope", ["preventive_maintenance", "emergency_callouts", "spare_parts", "covered_bus_count", "exclusions"]),
    ("Service & warranty", ["emergency_response_hours", "workmanship_warranty_months", "parts_warranty_months",
                            "bid_validity_days"]),
    ("Commercial (AED)", ["base_price_aed", "vat_rate_percent", "vat_amount_aed", "total_price_aed"]),
]
SCOPE_CODES = {"SCOPE_EXCLUDED", "SCOPE_UNCLEAR", "ASSET_COUNT_MISMATCH", "ASSET_COUNT_MISSING"}
PRICE_CODES = {"VAT_MISMATCH", "TOTAL_MISMATCH", "TOTAL_NOT_SUM_OF_PARTS", "AMOUNT_MISSING", "VAT_RATE_UNEXPECTED"}


def assess(ext: BidExtraction) -> dict:
    codes = {i.code for i in ext.issues}
    scope_gaps = [i.message for i in ext.issues if i.code in SCOPE_CODES]
    price_q = [i.message for i in ext.issues if i.code in PRICE_CODES]
    other_q = [i.message for i in ext.issues if i.code not in SCOPE_CODES | PRICE_CODES and i.severity != "info"]
    if any(i.code in {"SCOPE_EXCLUDED", "ASSET_COUNT_MISMATCH"} for i in ext.issues):
        status, label = "not_comparable", "Not like-for-like: scope gap"
    elif scope_gaps or price_q:
        status, label = "clarify", "Clarify before comparing"
    elif other_q:
        status, label = "comparable_with_questions", "Same scope; open technical questions"
    else:
        status, label = "comparable", "Comparable on same scope"
    return {"status": status, "label": label, "scope_gaps": scope_gaps, "price_questions": price_q,
            "other_questions": other_q, "has_embedded_instructions": "EMBEDDED_INSTRUCTIONS" in codes}


def build_matrix(bids: list[tuple[dict, BidExtraction]], req: TenderRequirements) -> dict:
    columns = []
    for doc, ext in bids:
        total = ext.amounts.get("total")
        calc_total = total.calculated if total else None
        eff_total = total.effective if total else None
        columns.append({
            "document_id": doc["id"], "filename": doc["filename"], "source": ext.source, "model": ext.model,
            "supplier": ext.fields["supplier_name"].effective or doc["filename"],
            "assessment": assess(ext),
            "effective_total": str(eff_total) if eff_total is not None else None,
            "calculated_total": str(calc_total) if calc_total is not None else None,
            "open_issues": len(ext.issues),
        })
    # cheapest among bids priced on the same scope; informational only, never an award recommendation
    same = [(Decimal(c["effective_total"]), c["document_id"]) for c in columns
            if c["assessment"]["status"] != "not_comparable" and c["effective_total"]]
    lowest = min(same)[1] if same else None
    rows = []
    for group, names in GROUPS:
        for n in names:
            cells = []
            for doc, ext in bids:
                f = ext.fields[n]
                cells.append({"document_id": doc["id"], "field": n, "value": None if f.effective is None else str(f.effective),
                              "raw_value": f.raw_value, "status": f.status, "citation": f.evidence.citation,
                              "page": f.evidence.page, "excerpt": f.evidence.excerpt, "flags": f.flags,
                              "corrected": f.corrected, "approved": f.approved,
                              "issue_codes": sorted({i.code for i in ext.issues if i.field == n})})
            rows.append({"group": group, "field": n, "label": bids[0][1].fields[n].label if bids else n, "cells": cells})
    # amount reconciliation rows (declared vs calculated vs reviewer)
    for key, label in (("vat", "VAT: calculated by system"), ("total", "Total: calculated by system")):
        cells = []
        for doc, ext in bids:
            a = ext.amounts.get(key)
            cells.append({"document_id": doc["id"], "field": f"calc_{key}",
                          "value": str(a.calculated) if a and a.calculated is not None else None,
                          "declared": str(a.declared) if a and a.declared is not None else None,
                          "reviewer_corrected": str(a.reviewer_corrected) if a and a.reviewer_corrected is not None else None,
                          "mismatch": bool(a and a.declared is not None and a.calculated is not None
                                           and abs(a.declared - a.calculated) > Decimal("1")),
                          "status": "calculated"})
        rows.append({"group": "Commercial (AED)", "field": f"calc_{key}", "label": label, "cells": cells, "derived": True})
    return {"requirements": req.model_dump(mode="json"), "columns": columns, "rows": rows,
            "lowest_same_scope_document_id": lowest}
