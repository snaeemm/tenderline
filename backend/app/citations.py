"""Verify that a model-supplied excerpt really occurs on the cited page."""
from __future__ import annotations

import re
import unicodedata

from rapidfuzz import fuzz

from .pdf_text import PageText
from .schemas import CitationStatus, Evidence

FUZZY_THRESHOLD = 90.0
_DASHES = dict.fromkeys(map(ord, "‐‑‒–—−"), "-")
_QUOTES = {ord("‘"): "'", ord("’"): "'", ord("“"): '"', ord("”"): '"'}


def normalize(text: str) -> str:
    t = unicodedata.normalize("NFKC", text).translate(_DASHES).translate(_QUOTES).lower()
    t = re.sub(r"\s+", " ", t)
    return t.strip(" .;:,\"'")


def verify_excerpt(excerpt: str | None, page: int | None, pages: list[PageText]) -> Evidence:
    if not excerpt or not excerpt.strip():
        return Evidence(page=page, excerpt=excerpt, citation=CitationStatus.none)
    needle = normalize(excerpt)
    by_page = {p.page: normalize(p.text) for p in pages}

    if page in by_page and needle in by_page[page]:
        return Evidence(page=page, excerpt=excerpt, citation=CitationStatus.verified, match_score=100.0)
    for pno, hay in by_page.items():
        if needle in hay:
            return Evidence(page=pno, excerpt=excerpt, citation=CitationStatus.wrong_page, match_score=100.0)
    if len(needle) >= 12:
        # prefer the cited page; otherwise the best-scoring page (page number is corrected)
        scored = sorted(((fuzz.partial_ratio(needle, hay) + (0.5 if pno == page else 0), pno) for pno, hay in by_page.items()),
                        reverse=True)
        score, best = scored[0]
        score = min(score, 100.0)
        if score >= FUZZY_THRESHOLD:
            return Evidence(page=best, excerpt=excerpt, citation=CitationStatus.approximate, match_score=round(score, 1))
    return Evidence(page=page, excerpt=excerpt, citation=CitationStatus.not_found)


def value_in_excerpt(value: str, excerpt: str | None) -> bool:
    """Numbers must literally appear in their supporting excerpt (commas ignored)."""
    if not excerpt:
        return False
    digits = re.sub(r"[,\s]", "", value)
    return digits in re.sub(r"[,\s]", "", excerpt)
