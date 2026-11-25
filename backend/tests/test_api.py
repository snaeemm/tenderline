"""API flow with an isolated SQLite DB; LLM never called (demo uses precomputed results)."""
import importlib
import os

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    monkeypatch.setenv("OLLAMA_BASE_URL", "http://127.0.0.1:9")  # unreachable on purpose
    from app import db, services, main
    importlib.reload(db); importlib.reload(services); importlib.reload(main)
    with TestClient(main.app) as c:
        yield c


def demo(client):
    r = client.post("/api/demo")
    assert r.status_code == 200
    return r.json()


def test_health_reports_llm_unavailable(client):
    assert client.get("/api/health").json()["llm_available"] is False


def test_demo_opens_with_precomputed_results(client):
    t = demo(client)
    assert len(t["documents"]) == 4 and all(d["status"] == "done" for d in t["documents"])
    assert {d["source"] for d in t["documents"] if d["role"] == "bid"} == {"precomputed"}
    assert demo(client)["id"] == t["id"]  # idempotent: one click reopens the same workspace


def test_comparison_matrix_and_comparability(client):
    t = demo(client)
    m = client.get(f"/api/tenders/{t['id']}/comparison").json()
    by = {c["supplier"]: c["assessment"]["status"] for c in m["columns"]}
    assert by["Falcon Fleet Services LLC"] == "not_comparable"
    assert by["Gulf Axle Technical Services LLC"] == "clarify"
    assert by["Desert Line Mobility Maintenance LLC"] == "comparable_with_questions"
    calc = next(r for r in m["rows"] if r["field"] == "calc_vat")
    gulf = next(c for c in calc["cells"] if c["mismatch"])
    assert gulf["declared"] == "117000.00" and gulf["value"] == "107000.00"


def test_reviewer_correction_is_audited_and_persisted(client):
    t = demo(client)
    falcon = next(d for d in t["documents"] if d["filename"] == "bid_falcon_fleet.pdf")
    r = client.patch(f"/api/documents/{falcon['id']}/fields/base_price_aed",
                     json={"action": "correct", "value": "1,850,000.00", "reviewer": "A. Reviewer",
                           "reason": "Subtotal row on p3 reads AED 1,850,000.00"})
    assert r.status_code == 200, r.text
    ext = r.json()
    assert ext["amounts"]["base"]["reviewer_corrected"] == "1850000.00"
    assert ext["amounts"]["total"]["calculated"] == "1942500.00"
    assert "AMOUNT_MISSING" not in {i["code"] for i in ext["issues"]}
    log = client.get(f"/api/tenders/{t['id']}/audit").json()
    e = next(a for a in log if a["action"] == "correct")
    assert (e["reviewer"], e["field"], e["new_value"], e["reason"]) == (
        "A. Reviewer", "base_price_aed", "1850000.00", "Subtotal row on p3 reads AED 1,850,000.00")
    assert e["old_value"] is None and e["at"]


def test_correction_requires_reason_and_valid_value(client):
    t = demo(client)
    d = next(d for d in t["documents"] if d["role"] == "bid")
    base = f"/api/documents/{d['id']}/fields/vat_amount_aed"
    assert client.patch(base, json={"action": "correct", "value": "1", "reviewer": "x"}).status_code == 422
    assert client.patch(base, json={"action": "correct", "value": "lots", "reviewer": "x", "reason": "r"}).status_code == 422


def test_unverified_value_cannot_be_approved_blindly(client):
    t = demo(client)
    falcon = next(d for d in t["documents"] if d["filename"] == "bid_falcon_fleet.pdf")
    r = client.patch(f"/api/documents/{falcon['id']}/fields/base_price_aed", json={"action": "approve", "reviewer": "x"})
    assert r.status_code == 422


def test_upload_validation_and_manual_mode(client, tmp_path):
    t = client.post("/api/tenders", json={"name": "My tender"}).json()
    bad = client.post(f"/api/tenders/{t['id']}/documents", data={"role": "bid"}, files={"file": ("x.pdf", b"hello", "application/pdf")})
    assert bad.status_code == 415
    from tests.conftest import SAMPLES
    from reportlab.pdfgen import canvas
    p = tmp_path / "new_bid.pdf"
    c = canvas.Canvas(str(p)); c.drawString(72, 720, "Supplier: Example Contracting LLC (fictional). Price AED 10.00"); c.save()
    r = client.post(f"/api/tenders/{t['id']}/documents", data={"role": "bid"}, files={"file": ("new_bid.pdf", p.read_bytes(), "application/pdf")})
    assert r.status_code == 202
    doc = client.get(f"/api/documents/{r.json()['id']}").json()
    assert doc["status"] == "done" and doc["extraction"]["source"] == "none"
    assert "MANUAL_REVIEW_REQUIRED" in {i["code"] for i in doc["extraction"]["issues"]}


def test_workspace_survives_restart(client):
    t = demo(client)
    from app import main
    with TestClient(main.app) as c2:  # startup hook runs again against the same DB file
        assert c2.get(f"/api/tenders/{t['id']}").json()["documents"][0]["status"] == "done"


def test_evidence_page_and_highlight(client):
    t = demo(client)
    gulf = next(d for d in t["documents"] if d["filename"] == "bid_gulf_axle.pdf")
    png = client.get(f"/api/documents/{gulf['id']}/pages/3.png")
    assert png.status_code == 200 and png.content[:4] == b"\x89PNG"
    h = client.get(f"/api/documents/{gulf['id']}/highlight", params={"page": 3, "excerpt": "VAT at 5% 117,000.00"}).json()
    assert h["score"] >= 95 and len(h["boxes"]) == 4


def test_csv_export(client):
    t = demo(client)
    csv = client.get(f"/api/tenders/{t['id']}/export/comparison.csv").text
    assert "Not commissioned" in csv and "Total (AED, incl. VAT)" in csv


def test_brief_uses_only_approved_facts(client):
    t = demo(client)
    tid = t["id"]
    assert client.post(f"/api/tenders/{tid}/brief/generate").status_code == 422  # nothing approved yet
    gulf = next(d for d in t["documents"] if d["filename"] == "bid_gulf_axle.pdf")
    for f in ("supplier_name", "base_price_aed", "vat_rate_percent", "vat_amount_aed"):
        assert client.patch(f"/api/documents/{gulf['id']}/fields/{f}", json={"action": "approve", "reviewer": "R"}).status_code == 200
    b = client.post(f"/api/tenders/{tid}/brief/generate").json()
    assert b["source"] == "template" and b["unsupported_numbers"] == []
    gfacts = next(x for x in b["facts"] if x["document_id"] == gulf["id"])
    assert {f["field"] for f in gfacts["approved_facts"]} == {"Supplier", "Base price (AED, excl. VAT)", "VAT rate (%)", "VAT (AED)"}
    assert "2,257,000.00" not in str(b["facts"])  # unapproved total never reaches the brief
    assert any("VAT" in m for m in gfacts["findings"])
    edited = client.put(f"/api/tenders/{tid}/brief", json={"reviewer": "R", "summary_md": "Edited by reviewer.",
                                                           "clarifications": b["clarifications"]}).json()
    assert edited["summary_md"] == "Edited by reviewer."
    md = client.get(f"/api/tenders/{tid}/export/brief.md").text
    assert "Edited by reviewer." in md and "not an award decision" in md and "Not commissioned" in md


def test_unsupported_number_guard():
    from app.brief import unsupported_numbers
    from app.schemas import TenderRequirements
    facts = [{"approved_facts": [{"value": "2,140,000.00"}]}]
    assert unsupported_numbers("Base AED 2,140,000.00 but total 1,500,000", facts, TenderRequirements()) == ["1,500,000"]


def test_unsupported_claim_guard_catches_unapproved_response_time():
    from app.brief import unsupported_claims
    facts = [{"supplier": "Gulf Axle", "filename": "bid_gulf_axle.pdf",
              "approved_facts": [{"value": "12"}, {"value": "2,140,000.00"}]},
             {"supplier": "Desert Line", "filename": "bid_desert_line.pdf", "approved_facts": [{"value": "2"}]}]
    text = ("- **Gulf Axle**\n  - Included emergency call-outs with a 2-hour response time (bid_gulf_axle.pdf p.1).\n"
            "  - Workmanship warranty is 12 months.\n- **Desert Line**: 2 hours response.")
    assert unsupported_claims(text, facts) == ["Gulf Axle: '2 hour' is not among this supplier's approved facts"]
