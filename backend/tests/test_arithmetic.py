from decimal import Decimal

from app.arithmetic import parse_money, parse_percent, reconcile

D = Decimal


def codes(issues):
    return {i.code for i in issues}


def test_parse_money():
    assert parse_money("AED 1,850,000.00") == D("1850000.00")
    assert parse_money("92,500") == D("92500.00")
    assert parse_money("1,000 or 2,000") is None  # ambiguous -> not guessed
    assert parse_money("Excluded") is None


def test_parse_percent():
    assert parse_percent("5%") == D("5") and parse_percent("VAT at 5 %") == D("5")


def test_consistent_bid_has_no_issues():
    amounts, issues = reconcile(D("1850000.00"), D("5"), D("92500.00"), D("1942500.00"))
    assert issues == [] and amounts["total"].calculated == D("1942500.00")


def test_inconsistent_vat_detected():  # seeded Gulf Axle case
    amounts, issues = reconcile(D("2140000.00"), D("5"), D("117000.00"), D("2257000.00"))
    assert codes(issues) == {"VAT_MISMATCH", "TOTAL_MISMATCH"}
    assert amounts["vat"].declared == D("117000.00") and amounts["vat"].calculated == D("107000.00")
    assert amounts["total"].calculated == D("2247000.00")


def test_total_not_sum_of_parts():
    _, issues = reconcile(D("100.00"), D("5"), D("5.00"), D("200.00"))
    assert "TOTAL_NOT_SUM_OF_PARTS" in codes(issues)


def test_rounding_tolerance_is_decimal_exact():
    _, issues = reconcile(D("333.33"), D("5"), D("16.67"), D("350.00"))
    assert issues == []
    assert isinstance(reconcile(D("0.10"), D("5"), None, None)[0]["vat"].calculated, Decimal)


def test_missing_amounts_flagged():
    _, issues = reconcile(None, D("5"), None, None)
    assert codes(issues) == {"AMOUNT_MISSING"}
