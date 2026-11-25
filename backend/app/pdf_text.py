"""Page-level PDF text extraction (pdfplumber). Page numbers are 1-based everywhere."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import pdfplumber

# Footer boilerplate on the synthetic PDFs; stripped so it is never cited as evidence.
_BOILERPLATE_PREFIXES = ("FICTIONAL SAMPLE -",)


@dataclass(frozen=True)
class PageText:
    page: int
    text: str

    @property
    def readable(self) -> bool:
        return len(self.text.strip()) >= 20


def extract_pages(pdf_path: str | Path) -> list[PageText]:
    pages: list[PageText] = []
    with pdfplumber.open(str(pdf_path)) as pdf:
        for i, page in enumerate(pdf.pages, start=1):
            try:
                raw = page.extract_text() or ""
            except Exception:  # corrupt page content stream
                raw = ""
            lines = [ln for ln in raw.splitlines()
                     if not ln.startswith(_BOILERPLATE_PREFIXES) and ln.strip() != f"Page {i}"]
            pages.append(PageText(page=i, text="\n".join(lines)))
    return pages
