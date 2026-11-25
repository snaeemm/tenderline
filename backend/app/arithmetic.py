"""Deterministic commercial arithmetic. Decimal only - floats never touch money."""
from __future__ import annotations

import re
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from .schemas import Amount, Issue

CENT = Decimal("0.01")
TOLERANCE = Decimal("1.00")  # AED; absorbs legitimate rounding in supplier schedules


def parse_money(text: str | None) -> Decimal | None:
    """'AED 1,850,000.00' -> Decimal('1850000.00'). Returns None if not exactly one number."""
    if text is None:
        return None
    nums = re.findall(r"\d[\d,]*(?:\.\d+)?", text)
    if len(nums) != 1:
        return None
    try:
        return Decimal(nums[0].replace(",", "")).quantize(CENT, ROUND_HALF_UP)
    except InvalidOperation:
        return None


def parse_percent(text: str | None) -> Decimal | None:
    if text is None:
        return None
    nums = re.findall(r"\d+(?:\.\d+)?", text)
    return Decimal(nums[0]) if len(nums) == 1 else None


def reconcile(base: Decimal | None, rate: Decimal | None, vat: Decimal | None, total: Decimal | None
              ) -> tuple[dict[str, Amount], list[Issue]]:
    issues: list[Issue] = []
    calc_vat = (base * rate / 100).quantize(CENT, ROUND_HALF_UP) if base is not None and rate is not None else None
    calc_total = (base + calc_vat) if base is not None and calc_vat is not None else None
    amounts = {
        "base": Amount(declared=base, calculated=base),
        "vat": Amount(declared=vat, calculated=calc_vat),
        "total": Amount(declared=total, calculated=calc_total),
    }
    if rate is not None and rate != Decimal("5"):
        issues.append(Issue(code="VAT_RATE_UNEXPECTED", severity="warning", field="vat_rate_percent",
                            message=f"Declared VAT rate {rate}% differs from the 5% required by the tender."))
    if vat is not None and calc_vat is not None and abs(vat - calc_vat) > TOLERANCE:
        issues.append(Issue(code="VAT_MISMATCH", severity="critical", field="vat_amount_aed",
                            message=f"Declared VAT AED {vat:,} but {rate}% of AED {base:,} is AED {calc_vat:,} "
                                    f"(difference AED {vat - calc_vat:,})."))
    if total is not None and calc_total is not None and abs(total - calc_total) > TOLERANCE:
        issues.append(Issue(code="TOTAL_MISMATCH", severity="critical", field="total_price_aed",
                            message=f"Declared total AED {total:,} but base + calculated VAT is AED {calc_total:,} "
                                    f"(difference AED {total - calc_total:,})."))
    if None not in (base, vat, total) and abs(base + vat - total) > TOLERANCE:
        issues.append(Issue(code="TOTAL_NOT_SUM_OF_PARTS", severity="critical", field="total_price_aed",
                            message=f"Declared base + declared VAT (AED {base + vat:,}) does not equal declared total AED {total:,}."))
    for key, f in (("base", "base_price_aed"), ("total", "total_price_aed")):
        if amounts[key].declared is None:
            issues.append(Issue(code="AMOUNT_MISSING", severity="critical", field=f,
                                message=f"{key.title()} amount could not be established from the bid."))
    return amounts, issues
