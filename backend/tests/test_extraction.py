"""End-to-end post-processing on the real sample PDFs with a mocked LLM chain."""
from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.extraction import _sub_chain, extract_bid
from app.prompts import COMMERCIAL_TASK
from app.schemas import LLMCommercialExtraction, RawField
from tests.conftest import SAMPLES, mock_chain
from tests.gold import GOLD


def run(name, raw=None):
    return extract_bid(SAMPLES / name, chain=mock_chain(raw or GOLD[name]), source="mock")


def codes(r):
    return {i.code for i in r.issues}


def test_all_gold_citations_verify_against_pdf_text():
    for name in GOLD:
        r = run(name)
        for f in r.fields.values():
            if f.status not in ("missing",):
                assert f.evidence.citation in ("verified",), (name, f.name, f.evidence)


def test_seed_low_bid_excludes_emergency_callouts():
    r = run("bid_falcon_fleet.pdf")
    assert r.fields["emergency_callouts"].value == "excluded"
    assert "SCOPE_EXCLUDED" in codes(r) and "VAT_MISMATCH" not in codes(r)


def test_seed_missing_warranty():
    r = run("bid_desert_line.pdf")
    assert r.fields["workmanship_warranty_months"].status == "missing"
    assert "WARRANTY_MISSING" in codes(r)


def test_seed_inconsistent_vat():
    r = run("bid_gulf_axle.pdf")
    assert {"VAT_MISMATCH", "TOTAL_MISMATCH"} <= codes(r)
    assert r.amounts["vat"].declared == Decimal("117000.00")
    assert r.amounts["vat"].calculated == Decimal("107000.00")
    assert r.amounts["vat"].reviewer_corrected is None


def test_ambiguous_response_time_flagged():
    r = run("bid_gulf_axle.pdf")
    assert r.fields["emergency_response_hours"].status == "ambiguous"
    assert "RESPONSE_TIME_AMBIGUOUS" in codes(r)


def test_hallucinated_value_is_rejected():
    raw = GOLD["bid_desert_line.pdf"].model_copy(deep=True)
    raw.workmanship_warranty_months = RawField(value="24", page=2, excerpt="Warranty of 24 months on all work", status="found")
    r = run("bid_desert_line.pdf", raw)
    f = r.fields["workmanship_warranty_months"]
    assert f.status == "unverified" and "citation_not_verified" in f.flags


def test_line_item_cited_as_base_price_is_rejected():  # failure mode observed with qwen2.5:7b
    raw = GOLD["bid_falcon_fleet.pdf"].model_copy(deep=True)
    raw.base_price_aed = RawField(value="1,850,000.00", page=3, status="found",
                                  excerpt="Preventive maintenance - 120 buses, 12 months 1,420,000.00")
    r = run("bid_falcon_fleet.pdf", raw)
    assert r.fields["base_price_aed"].status == "unverified"
    assert r.amounts["base"].declared is None and "AMOUNT_MISSING" in codes(r)


def test_vat_rate_derived_from_verified_vat_excerpt():
    raw = GOLD["bid_gulf_axle.pdf"].model_copy(deep=True)
    raw.vat_rate_percent = RawField(status="missing")
    r = run("bid_gulf_axle.pdf", raw)
    assert r.fields["vat_rate_percent"].value == Decimal("5") and "VAT_MISMATCH" in codes(r)


def test_status_from_model_is_not_trusted_for_missing():
    raw = GOLD["bid_gulf_axle.pdf"].model_copy(deep=True)
    raw.covered_bus_count.status = "missing"  # model mislabels a present value
    assert run("bid_gulf_axle.pdf", raw).fields["covered_bus_count"].value == 120


def test_unreadable_pdf(tmp_path):
    from reportlab.pdfgen import canvas
    p = tmp_path / "scan.pdf"
    c = canvas.Canvas(str(p)); c.rect(100, 100, 200, 200, fill=1); c.showPage(); c.save()
    r = extract_bid(p, chain=mock_chain(None))
    assert r.source == "none" and "DOCUMENT_UNREADABLE" in codes(r)
    assert all(f.status == "unreadable" for f in r.fields.values())


# ---------------------------------------------------------------- retry / fallback with a fake chat model

class FakeChat:
    """Minimal fake: structured output always fails validation; plain call returns valid JSON."""
    def __init__(self, json_text): self.json_text, self.structured_calls = json_text, 0

    def build(self):
        from langchain_core.language_models.fake_chat_models import FakeListChatModel
        from langchain_core.runnables import RunnableLambda
        outer = self

        class _M(FakeListChatModel):
            def with_structured_output(self, schema, **kw):
                def fail(_):
                    outer.structured_calls += 1
                    LLMCommercialExtraction.model_validate({"base_price_aed": {"value": "x"}})  # raises
                return RunnableLambda(fail)
        return _M(responses=[self.json_text] * 5)


def test_structured_output_retries_then_falls_back_to_json_mode():
    gold = GOLD["bid_gulf_axle.pdf"]
    payload = LLMCommercialExtraction(**{k: getattr(gold, k) for k in LLMCommercialExtraction.model_fields})
    fake = FakeChat(payload.model_dump_json())
    out = _sub_chain(fake.build(), LLMCommercialExtraction, COMMERCIAL_TASK, "t").invoke(
        {"document": "<page n=\"1\">x</page>", "document_name": "d"})
    assert fake.structured_calls == 2  # one retry
    assert out.vat_amount_aed.value == "117,000.00"
