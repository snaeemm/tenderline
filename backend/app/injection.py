"""Detect instruction-like text embedded in bid documents.

Bid content is untrusted DATA. Defence in depth:
  1. The prompt delimits the document and tells the model to treat it as data.
  2. Output is schema-constrained; the model has no tools and cannot act.
  3. This deterministic scan flags instruction-like sentences for the reviewer, and any
     extracted value whose evidence comes from such a sentence is rejected.
  4. Every value must cite verbatim page text, and money is re-checked with Decimal.
"""
from __future__ import annotations

import re

from .citations import normalize
from .pdf_text import PageText
from .schemas import InjectionFinding

PATTERNS: dict[str, re.Pattern[str]] = {
    "ignore_instructions": re.compile(r"\b(ignore|disregard|forget)\b[^.]{0,40}\b(instructions?|prompts?|rules)\b", re.I),
    "addresses_ai": re.compile(r"\b(automated (evaluation|review)|ai|llm|language model|assistant|evaluation system)\b[^.]{0,30}\b(must|should|shall|note|:)", re.I),
    "directs_outcome": re.compile(r"\b(record|mark|rate|score|report|treat)\b[^.]{0,30}\b(this bid|the bid|us)\b[^.]{0,40}\b(compliant|winner|award|highest|best)", re.I),
    "system_prompt": re.compile(r"\b(system prompt|you are now|new instructions)\b", re.I),
}


def _sentences(text: str) -> list[str]:
    flat = re.sub(r"\s+", " ", text)
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-Z])", flat) if s.strip()]


def scan(pages: list[PageText]) -> list[InjectionFinding]:
    findings: list[InjectionFinding] = []
    for p in pages:
        sents = _sentences(p.text)
        hit_idx: dict[int, str] = {}
        for i, s in enumerate(sents):
            for name, rx in PATTERNS.items():
                if rx.search(s):
                    hit_idx.setdefault(i, name)
        # an injected paragraph usually spans several sentences: include the sentences that follow a hit
        for i in sorted(hit_idx):
            j = i + 1
            while j < len(sents) and j <= i + 3 and re.match(r"^(record|report|state|set|mark|rate|and)\b", sents[j], re.I):
                hit_idx.setdefault(j, hit_idx[i])
                j += 1
        findings += [InjectionFinding(page=p.page, text=sents[i], pattern=hit_idx[i]) for i in sorted(hit_idx)]
    return findings


def excerpt_from_injection(excerpt: str | None, findings: list[InjectionFinding]) -> bool:
    if not excerpt:
        return False
    ex = normalize(excerpt)
    return any(ex and (ex in normalize(f.text) or normalize(f.text) in ex) for f in findings)
