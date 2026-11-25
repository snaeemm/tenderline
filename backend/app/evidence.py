"""Render a PDF page to PNG and locate an excerpt's bounding boxes for highlighting."""
from __future__ import annotations

import io
from functools import lru_cache
from pathlib import Path

import pdfplumber
import pypdfium2 as pdfium
from rapidfuzz import fuzz

from .citations import normalize

SCALE = 2.0  # 144 dpi


@lru_cache(maxsize=64)
def render_page_png(path: str, page: int) -> bytes:
    pdf = pdfium.PdfDocument(path)
    try:
        img = pdf[page - 1].render(scale=SCALE).to_pil()
        buf = io.BytesIO()
        img.save(buf, format="PNG", optimize=True)
        return buf.getvalue()
    finally:
        pdf.close()


def find_boxes(path: str | Path, page: int, excerpt: str) -> dict:
    """Return word boxes (as fractions of page size) covering the best match for the excerpt."""
    with pdfplumber.open(str(path)) as pdf:
        p = pdf.pages[page - 1]
        W, H = float(p.width), float(p.height)
        words = p.extract_words(keep_blank_chars=False, use_text_flow=True)
    target = normalize(excerpt).split()
    toks = [normalize(w["text"]) for w in words]
    n = len(target)
    best, best_i, best_len = 0.0, -1, n
    if n:
        for L in {n, max(1, n - 1), n + 1}:
            for i in range(0, max(1, len(toks) - L + 1)):
                s = fuzz.ratio(" ".join(target), " ".join(toks[i:i + L]))
                if s > best:
                    best, best_i, best_len = s, i, L
    boxes = []
    if best >= 80 and best_i >= 0:
        boxes = [{"x": w["x0"] / W, "y": w["top"] / H, "w": (w["x1"] - w["x0"]) / W, "h": (w["bottom"] - w["top"]) / H}
                 for w in words[best_i:best_i + best_len]]
    return {"page": page, "score": round(best, 1), "boxes": boxes, "width": W, "height": H}
