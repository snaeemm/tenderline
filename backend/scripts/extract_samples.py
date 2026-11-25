"""Run live extraction on the sample bids and write precomputed JSON + a summary.

Usage: uv run python scripts/extract_samples.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.extraction import extract_bid  # noqa: E402
from app.llm import ollama_available  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
SAMPLES, OUT = ROOT / "data" / "samples", ROOT / "data" / "precomputed"

if not ollama_available():
    sys.exit("Ollama is not reachable at OLLAMA_BASE_URL; start it with `ollama serve`.")
OUT.mkdir(parents=True, exist_ok=True)
from app.tender import extract_requirements  # noqa: E402
req = extract_requirements(SAMPLES / "tender_brief.pdf")
(OUT / "tender_brief.json").write_text(req.model_dump_json(indent=2))
print("Tender requirements:", req.model_dump(mode="json", exclude={"evidence"}), "evidence for", list(req.evidence))
for pdf in sorted(SAMPLES.glob("bid_*.pdf")):
    r = extract_bid(pdf, requirements=req)
    (OUT / f"{pdf.stem}.json").write_text(r.model_dump_json(indent=2))
    print(f"\n=== {pdf.name}  ({r.latency_ms} ms, {r.model})")
    for f in r.fields.values():
        print(f"  {f.label:32} {str(f.value):28} p{f.evidence.page} {str(getattr(f.status,"value",f.status)):10} {getattr(f.evidence.citation,"value",f.evidence.citation)} {f.flags or ''}")
    for k, a in r.amounts.items():
        print(f"  amount.{k:6} declared={a.declared} calculated={a.calculated}")
    for i in r.issues:
        print(f"  [{i.severity}] {i.code}: {i.message[:110]}")
