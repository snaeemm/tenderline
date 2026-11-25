"""Deterministic review logic: recompute amounts and issues from *effective* values.

Effective value = reviewer correction if present, else the verified extracted value.
Called after extraction and after every reviewer correction, so the arithmetic and the
issue list always reflect the reviewer's current position.
"""
from __future__ import annotations

from decimal import Decimal

from . import arithmetic
from .schemas import Amount, BidExtraction, ExtractedField, FieldStatus, Issue, TenderRequirements

SCOPE_FIELDS = ("preventive_maintenance", "emergency_callouts", "spare_parts")
MONEY_TO_AMOUNT = {"base_price_aed": "base", "vat_amount_aed": "vat", "total_price_aed": "total"}


def _dec(v) -> Decimal | None:
    if v is None:
        return None
    return v if isinstance(v, Decimal) else arithmetic.parse_money(str(v))


def _extracted(f: ExtractedField):
    return f.value if f.status in (FieldStatus.found, FieldStatus.ambiguous, "found", "ambiguous") else None


def recompute(ext: BidExtraction, req: TenderRequirements | None = None) -> BidExtraction:
    req = req or TenderRequirements()
    F = ext.fields
    eff = {n: f.effective for n, f in F.items()}

    base, vat, total = (_dec(eff[n]) for n in MONEY_TO_AMOUNT)
    rate = eff["vat_rate_percent"]
    rate = rate if isinstance(rate, Decimal) or rate is None else arithmetic.parse_percent(str(rate))
    amounts, issues = arithmetic.reconcile(base, rate, vat, total)
    # keep declared (supplier) and reviewer-corrected amounts distinct
    for fname, key in MONEY_TO_AMOUNT.items():
        f = F[fname]
        amounts[key].declared = _dec(_extracted(f))
        amounts[key].reviewer_corrected = _dec(f.reviewer_value) if f.corrected else None
    if rate is not None and rate != req.vat_rate_percent:
        for i in issues:
            if i.code == "VAT_RATE_UNEXPECTED":
                i.message = f"Declared VAT rate {rate}% differs from the {req.vat_rate_percent}% required by the tender."

    for name in req.required_scope:
        f = F[name]
        if eff[name] == "excluded":
            issues.append(Issue(code="SCOPE_EXCLUDED", severity="critical", field=name, page=f.evidence.page,
                                message=f"{f.label} is excluded; the bid does not price the full tender scope."))
        elif eff[name] is None:
            issues.append(Issue(code="SCOPE_UNCLEAR", severity="warning", field=name,
                                message=f"{f.label}: coverage not clearly stated."))
    buses = eff["covered_bus_count"]
    if buses is None:
        issues.append(Issue(code="ASSET_COUNT_MISSING", severity="warning", field="covered_bus_count",
                            message="Number of buses covered not stated."))
    elif int(buses) != req.bus_count:
        issues.append(Issue(code="ASSET_COUNT_MISMATCH", severity="critical", field="covered_bus_count",
                            page=F["covered_bus_count"].evidence.page,
                            message=f"Bid covers {buses} buses; tender requires {req.bus_count}."))
    w = eff["workmanship_warranty_months"]
    if w is None:
        issues.append(Issue(code="WARRANTY_MISSING", severity="critical", field="workmanship_warranty_months",
                            message=f"No workmanship warranty stated (tender requires >= {req.min_workmanship_warranty_months} months)."))
    elif int(w) < req.min_workmanship_warranty_months:
        issues.append(Issue(code="WARRANTY_SHORT", severity="warning", field="workmanship_warranty_months",
                            message=f"Workmanship warranty {w} months is below the {req.min_workmanship_warranty_months} months required."))
    if eff["parts_warranty_months"] is None:
        issues.append(Issue(code="PARTS_WARRANTY_MISSING", severity="warning", field="parts_warranty_months",
                            message="No spare-parts warranty stated."))
    rt = F["emergency_response_hours"]
    if eff["emergency_callouts"] == "included":
        if not rt.corrected and (rt.status in (FieldStatus.ambiguous, "ambiguous") or "multiple_response_times" in rt.flags):
            issues.append(Issue(code="RESPONSE_TIME_AMBIGUOUS", severity="warning", field=rt.name, page=rt.evidence.page,
                                message=f"Emergency response time is conditional or unclear: {rt.raw_value!r}."))
        elif eff["emergency_response_hours"] is not None and int(eff["emergency_response_hours"]) > req.emergency_response_hours:
            issues.append(Issue(code="RESPONSE_TIME_ABOVE_SLA", severity="warning", field=rt.name, page=rt.evidence.page,
                                message=f"Response time {eff['emergency_response_hours']}h exceeds the {req.emergency_response_hours}h requirement."))
    for f in F.values():
        if f.status in (FieldStatus.unverified, "unverified") and not f.corrected:
            issues.append(Issue(code="UNVERIFIED_VALUE", severity="warning", field=f.name, page=f.evidence.page,
                                message=f"{f.label}: the value could not be confirmed from the PDF. Check the page and enter it."))
    ext.amounts = amounts
    ext.issues = issues + list(ext.doc_issues)
    return ext
