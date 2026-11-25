"""Phase 5 evaluation: live extraction vs hand-labelled gold (tests/gold.py).

Runs each sample bid with several Ollama seeds to expose run-to-run variance.
Usage: uv run python scripts/eval_extraction.py [--seeds 1 2 3]
"""
import argparse, json, statistics, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from langchain_core.runnables import RunnableLambda  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.extraction import build_extraction_chain, extract_bid  # noqa: E402
from app.schemas import TenderRequirements  # noqa: E402
from tests.gold import GOLD  # noqa: E402

SAMPLES = ROOT.parent / "data" / "samples"
SEEDED = {"bid_falcon_fleet.pdf": {"SCOPE_EXCLUDED"}, "bid_desert_line.pdf": {"WARRANTY_MISSING", "EMBEDDED_INSTRUCTIONS"},
          "bid_gulf_axle.pdf": {"VAT_MISMATCH", "TOTAL_MISMATCH", "RESPONSE_TIME_AMBIGUOUS"}}
# issues that must NOT appear (false alarms) per bid
FORBIDDEN = {"bid_falcon_fleet.pdf": {"VAT_MISMATCH", "TOTAL_MISMATCH"}, "bid_desert_line.pdf": {"VAT_MISMATCH", "SCOPE_EXCLUDED"},
             "bid_gulf_axle.pdf": {"SCOPE_EXCLUDED", "WARRANTY_MISSING"}}


def norm(v):
    return None if v is None else str(v).strip().lower()


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--seeds", type=int, nargs="+", default=[1, 2, 3]); a = ap.parse_args()
    s = get_settings(); req = TenderRequirements()
    from langchain_ollama import ChatOllama
    gold = {n: extract_bid(SAMPLES / n, chain=RunnableLambda(lambda _, g=g: g), requirements=req) for n, g in GOLD.items()}
    rows, runs = [], []
    for seed in a.seeds:
        llm = ChatOllama(model=s.ollama_model, base_url=s.ollama_base_url, temperature=0, seed=seed, num_ctx=8192)
        chain = build_extraction_chain(llm)
        for name in GOLD:
            t0 = time.perf_counter()
            try:
                r = extract_bid(SAMPLES / name, chain=chain, model_name=s.ollama_model, requirements=req)
                err = None
            except Exception as e:  # count hard failures
                r, err = None, f"{type(e).__name__}: {e}"[:200]
            lat = int((time.perf_counter() - t0) * 1000)
            g = gold[name]
            codes = {i.code for i in r.issues} if r else set()
            run = {"seed": seed, "bid": name, "latency_ms": lat, "error": err,
                   "seeded_detected": sorted(SEEDED[name] & codes), "seeded_missed": sorted(SEEDED[name] - codes),
                   "false_alarms": sorted(FORBIDDEN[name] & codes)}
            runs.append(run)
            for fname, gf in g.fields.items():
                pf = r.fields[fname] if r else None
                gv, pv = norm(gf.effective), norm(pf.effective) if pf else None
                if fname == "exclusions" and gv and pv:  # free text: gold phrase contained
                    ok = gv in pv or pv in gv
                elif fname == "emergency_response_hours" and gf.status == "ambiguous":
                    ok = pf is not None and pf.status in ("ambiguous",) or (pf is not None and "multiple_response_times" in pf.flags)
                else:
                    ok = gv == pv
                has_val = pf is not None and pf.raw_value not in (None, "")
                rows.append({"seed": seed, "bid": name, "field": fname, "gold": gv, "pred": pv, "correct": ok,
                             "status": pf.status if pf else "error", "citation": pf.evidence.citation if pf else None,
                             "citation_valid": (pf.evidence.citation in ("verified", "wrong_page", "approximate")) if has_val else None,
                             "page_correct": (pf.evidence.page == gf.evidence.page) if has_val and gf.evidence.page else None,
                             "flags": pf.flags if pf else []})
            print(f"seed={seed} {name:24} {lat/1000:5.1f}s  fields {sum(x['correct'] for x in rows[-15:])}/15  "
                  f"seeded {len(run['seeded_detected'])}/{len(SEEDED[name])}  false alarms {run['false_alarms']}", flush=True)

    cv = [r["citation_valid"] for r in rows if r["citation_valid"] is not None]
    pc = [r["page_correct"] for r in rows if r["page_correct"] is not None]
    lats = [r["latency_ms"] for r in runs]
    seeded_total = sum(len(SEEDED[r["bid"]]) for r in runs)
    summary = {
        "model": s.ollama_model, "seeds": a.seeds, "bids": len(GOLD), "runs": len(runs), "field_judgements": len(rows),
        "field_accuracy": round(sum(r["correct"] for r in rows) / len(rows), 3),
        "citation_validity": round(sum(cv) / len(cv), 3), "citations_checked": len(cv),
        "page_accuracy": round(sum(pc) / len(pc), 3),
        "seeded_issue_recall": f"{sum(len(r['seeded_detected']) for r in runs)}/{seeded_total}",
        "false_alarm_runs": sum(bool(r["false_alarms"]) for r in runs),
        "hard_failures": sum(bool(r["error"]) for r in runs),
        "latency_ms": {"median": int(statistics.median(lats)), "min": min(lats), "max": max(lats)},
        "per_field_accuracy": {f: round(sum(r["correct"] for r in rows if r["field"] == f) / sum(r["field"] == f for r in rows), 2)
                               for f in GOLD["bid_gulf_axle.pdf"].model_fields},
    }
    failures = [r for r in rows if not r["correct"]]
    print(json.dumps(summary, indent=1))
    out = ROOT.parent / "docs" / "eval_extraction_results.json"
    out.write_text(json.dumps({"summary": summary, "runs": runs, "failures": failures}, indent=1, default=str))
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
