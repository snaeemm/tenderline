from app.citations import value_in_excerpt, verify_excerpt
from app.pdf_text import PageText
from app.schemas import CitationStatus

PAGES = [PageText(1, "1. Scope\nWe cover 120 buses at the depot."),
         PageText(2, "4. Warranty\nWe provide a 12-month workmanship warranty and a 6-month warranty on parts.")]


def test_verbatim_on_cited_page():
    assert verify_excerpt("We cover 120 buses", 1, PAGES).citation == CitationStatus.verified


def test_whitespace_and_dash_normalisation():
    assert verify_excerpt("a 12–month   workmanship\nwarranty", 2, PAGES).citation == CitationStatus.verified


def test_wrong_page_is_corrected():
    ev = verify_excerpt("12-month workmanship warranty", 1, PAGES)
    assert ev.citation == CitationStatus.wrong_page and ev.page == 2


def test_heading_stitched_excerpt_is_approximate():
    ev = verify_excerpt("Warranty: We provide a 12-month workmanship warranty", 2, PAGES)
    assert ev.citation == CitationStatus.approximate and ev.page == 2


def test_fabricated_excerpt_rejected():
    assert verify_excerpt("Warranty is 36 months on all items", 2, PAGES).citation == CitationStatus.not_found


def test_no_excerpt():
    assert verify_excerpt(None, 2, PAGES).citation == CitationStatus.none


def test_value_must_appear_in_excerpt():
    assert value_in_excerpt("1,850,000.00", "Subtotal excluding VAT 1,850,000.00")
    assert not value_in_excerpt("1,850,000.00", "Preventive maintenance 1,420,000.00")
