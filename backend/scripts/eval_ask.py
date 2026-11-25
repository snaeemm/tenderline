"""Phase 6 evaluation: ask labelled questions against the demo bids and score answers + citations."""
import json, sys, tempfile, os
from pathlib import Path
os.environ.setdefault("DATA_DIR", tempfile.mkdtemp())
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import db, services, retrieval  # noqa: E402

# expected: supplier substring -> (expected keyword in answer, page that must be cited)
CASES = [
    ("Which bids cover emergency call-outs, and where does each supplier say so?",
     {"Falcon": ("exclud", 1), "Desert": ("24/7|cover|include|deliver|available", 1), "Gulf": ("offer|cover|include", 1)}),
    ("What warranty does each supplier offer?",
     {"Falcon": ("12", 2), "Desert": ("not stated", None), "Gulf": ("12", 2)}),
    ("What is each supplier's emergency response time?",
     {"Falcon": ("not applicable|exclud|not stated", None), "Desert": ("2 hours", 1), "Gulf": ("3 hours", 1)}),
    ("Does any bid list exclusions?",
     {"Falcon": ("emergency", 1), "Desert": ("not stated|no exclusions|none", None), "Gulf": ("accident|vandalism", 2)}),
]
import re  # noqa: E402
db.init(); tid = services.create_demo()
rows, lat = [], []
for q, exp in CASES:
    r = retrieval.ask(tid, q); lat.append(r["latency_ms"])
    for a in r["answers"]:
        key = next(k for k in exp if k in a["supplier"]); kw, page = exp[key]
        ans_ok = bool(re.search(kw, a["answer"], re.I))
        pages = {c["page"] for c in a["citations"] if c["verified"]}
        cite_ok = (page in pages) if page else True
        all_verified = all(c["verified"] for c in a["citations"])
        rows.append({"q": q[:40], "supplier": key, "answer_ok": ans_ok, "cite_ok": cite_ok, "all_quotes_verified": all_verified,
                     "answer": a["answer"][:140], "pages": sorted(p for p in pages if p)})
for x in rows:
    print(f"{x['supplier']:7} ans={'Y' if x['answer_ok'] else 'N'} cite={'Y' if x['cite_ok'] else 'N'} quotesOK={'Y' if x['all_quotes_verified'] else 'N'} {x['q']:40} | {x['answer']}")
n = len(rows)
summary = {"answers": n, "answer_correct": sum(x["answer_ok"] for x in rows), "citation_correct": sum(x["cite_ok"] for x in rows),
           "all_quotes_verified": sum(x["all_quotes_verified"] for x in rows), "latency_ms_per_question": lat}
print(json.dumps(summary))
out = Path(__file__).resolve().parents[2] / "docs" / "eval_ask_results.json"
out.parent.mkdir(exist_ok=True); out.write_text(json.dumps({"summary": summary, "rows": rows}, indent=1))
