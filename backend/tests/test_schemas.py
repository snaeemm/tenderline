import pytest
from pydantic import ValidationError

from app.schemas import FIELD_LABELS, Amount, LLMBidExtraction, LLMCommercialExtraction, LLMTechnicalExtraction, RawField
from decimal import Decimal


def test_status_is_required():
    with pytest.raises(ValidationError):
        RawField(value="x")


def test_status_enum_enforced():
    with pytest.raises(ValidationError):
        RawField(value="x", status="probably")


def test_merged_schema_covers_both_chains():
    assert set(LLMBidExtraction.model_fields) == set(LLMTechnicalExtraction.model_fields) | set(LLMCommercialExtraction.model_fields)
    assert set(LLMBidExtraction.model_fields) == set(FIELD_LABELS)


def test_missing_field_rejected():
    with pytest.raises(ValidationError):
        LLMCommercialExtraction(base_price_aed=RawField(status="missing"))


def test_amount_keeps_three_values_distinct():
    a = Amount(declared=Decimal("117000.00"), calculated=Decimal("107000.00"))
    assert a.effective == Decimal("117000.00")  # declared until a reviewer decides
    a.reviewer_corrected = Decimal("107000.00")
    assert (a.declared, a.calculated, a.reviewer_corrected, a.effective) == (
        Decimal("117000.00"), Decimal("107000.00"), Decimal("107000.00"), Decimal("107000.00"))
