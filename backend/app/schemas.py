"""Pydantic schemas.

Two layers:
  * LLM-facing schemas (``LLMBidExtraction``): what the model must return via
    ``.with_structured_output``. Everything is a string + page + excerpt; the model
    never does arithmetic or type conversion.
  * Domain schemas (``BidExtraction``): produced by deterministic Python after
    parsing, citation verification and Decimal reconciliation.
"""
from __future__ import annotations

from decimal import Decimal
from enum import Enum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, computed_field

# --------------------------------------------------------------------------- LLM layer


class RawField(BaseModel):
    """One value as read from the bid document by the model."""

    value: str | None = Field(None, description="Value exactly as written in the document, or null if not stated.")
    page: int | None = Field(None, description="1-based page number where the value appears.")
    excerpt: str | None = Field(None, description="Short verbatim quote (max ~30 words) from that page supporting the value.")
    status: Literal["found", "missing", "ambiguous"] = Field(
        description="found = clearly stated; missing = not stated anywhere; ambiguous = stated but unclear or conflicting.")
    note: str | None = Field(None, description="Optional short reason when status is ambiguous.")


class LLMTechnicalExtraction(BaseModel):
    supplier_name: RawField
    bid_reference: RawField = Field(description="The supplier's own bid/quotation number (NOT the tender reference).")
    covered_bus_count: RawField = Field(description="Number of buses covered by the offer.")
    preventive_maintenance: RawField = Field(description="Value must be 'included', 'excluded' or null.")
    emergency_callouts: RawField = Field(description="Value must be 'included', 'excluded' or null.")
    spare_parts: RawField = Field(description="Value must be 'included', 'excluded' or null.")
    emergency_response_hours: RawField = Field(description="Committed emergency attendance time in hours.")
    workmanship_warranty_months: RawField
    parts_warranty_months: RawField
    exclusions: RawField = Field(description="Exclusions as stated, semicolon-separated, or null.")
    bid_validity_days: RawField


class LLMCommercialExtraction(BaseModel):
    base_price_aed: RawField = Field(description="The 'subtotal excluding VAT' row of the price schedule - never an individual line item.")
    vat_rate_percent: RawField
    vat_amount_aed: RawField = Field(description="The AED amount on the VAT row (the number after the percentage), as written.")
    total_price_aed: RawField = Field(description="Total including VAT as written by the supplier.")


class LLMBidExtraction(LLMTechnicalExtraction, LLMCommercialExtraction):
    """Merged result of the technical and commercial chains."""


# --------------------------------------------------------------------------- domain layer


class FieldStatus(str, Enum):
    found = "found"
    missing = "missing"
    ambiguous = "ambiguous"
    unreadable = "unreadable"
    unverified = "unverified"  # model returned a value whose citation failed verification


class CitationStatus(str, Enum):
    verified = "verified"          # normalised excerpt found verbatim on the cited page
    approximate = "approximate"    # fuzzy match >= threshold on the cited page
    wrong_page = "wrong_page"      # found verbatim, but on a different page (page corrected)
    not_found = "not_found"        # not in the document -> value rejected
    none = "none"                  # no excerpt supplied (e.g. missing field)


class Evidence(BaseModel):
    page: int | None = None
    excerpt: str | None = None
    citation: CitationStatus = CitationStatus.none
    match_score: float | None = None


class ExtractedField(BaseModel):
    model_config = ConfigDict(use_enum_values=True)

    name: str
    label: str
    raw_value: str | None = None
    value: str | int | Decimal | None = None
    status: FieldStatus
    evidence: Evidence = Field(default_factory=Evidence)
    flags: list[str] = Field(default_factory=list)
    note: str | None = None
    # --- reviewer layer (never written by the model) ---
    reviewer_value: str | int | Decimal | None = None
    corrected: bool = False          # reviewer_value is authoritative (may be None = "confirmed not stated")
    approved: bool = False           # reviewer approved this fact for use in the brief
    reviewed_by: str | None = None
    reviewed_at: str | None = None

    @computed_field
    @property
    def effective(self) -> str | int | Decimal | None:
        if self.corrected:
            return self.reviewer_value
        return self.value if self.status in ("found", "ambiguous") else None


class Amount(BaseModel):
    """Keeps the three amounts distinct; ``effective`` is what downstream comparison uses."""

    declared: Decimal | None = None             # as written by the supplier
    calculated: Decimal | None = None           # deterministic Python (Decimal)
    reviewer_corrected: Decimal | None = None   # set only by a human reviewer (Phase 3)

    @computed_field
    @property
    def effective(self) -> Decimal | None:
        if self.reviewer_corrected is not None:
            return self.reviewer_corrected
        return self.declared


class Issue(BaseModel):
    code: str
    severity: Literal["info", "warning", "critical"]
    message: str
    field: str | None = None
    page: int | None = None


class InjectionFinding(BaseModel):
    page: int
    text: str
    pattern: str


class BidExtraction(BaseModel):
    model_config = ConfigDict(use_enum_values=True)

    document: str
    page_count: int
    source: Literal["llm", "fallback_json", "precomputed", "mock", "none"]
    model: str | None = None
    prompt_version: str
    latency_ms: int | None = None
    fields: dict[str, ExtractedField]
    amounts: dict[str, Amount]
    issues: list[Issue] = Field(default_factory=list)
    doc_issues: list[Issue] = Field(default_factory=list)  # document-level, not recomputed
    injection_findings: list[InjectionFinding] = Field(default_factory=list)


FIELD_LABELS: dict[str, str] = {
    "supplier_name": "Supplier",
    "bid_reference": "Bid reference",
    "covered_bus_count": "Buses covered",
    "preventive_maintenance": "Preventive maintenance",
    "emergency_callouts": "Emergency call-outs",
    "spare_parts": "Spare parts",
    "emergency_response_hours": "Emergency response (hours)",
    "workmanship_warranty_months": "Workmanship warranty (months)",
    "parts_warranty_months": "Parts warranty (months)",
    "exclusions": "Exclusions",
    "bid_validity_days": "Bid validity (days)",
    "base_price_aed": "Base price (AED, excl. VAT)",
    "vat_rate_percent": "VAT rate (%)",
    "vat_amount_aed": "VAT (AED)",
    "total_price_aed": "Total (AED, incl. VAT)",
}
assert set(FIELD_LABELS) == set(LLMBidExtraction.model_fields)


class TenderRequirements(BaseModel):
    """Requirements the bids are checked against (read from the tender brief)."""

    bus_count: int = 120
    emergency_response_hours: int = 2
    min_workmanship_warranty_months: int = 12
    vat_rate_percent: Decimal = Decimal("5")
    required_scope: list[str] = Field(default_factory=lambda: ["preventive_maintenance", "emergency_callouts", "spare_parts"])
    evidence: dict[str, Evidence] = Field(default_factory=dict)
    source: str = "default"


class LLMTenderExtraction(BaseModel):
    bus_count: RawField = Field(description="Total number of buses in the fleet to be maintained.")
    emergency_response_hours: RawField = Field(description="Maximum emergency attendance time in hours.")
    min_workmanship_warranty_months: RawField = Field(description="Minimum workmanship warranty in months.")
    vat_rate_percent: RawField = Field(description="VAT rate in percent.")
