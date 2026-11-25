"""Exports: comparison CSV (Phase 2) and evidence-backed brief Markdown (Phase 4)."""
from __future__ import annotations

import csv
import io

DISCLAIMER = ("Portfolio prototype - fictional suppliers and data. Not commissioned, endorsed or used by Dubai RTA. "
              "Award decisions and supplier communications remain with the reviewer.")


def comparison_csv(matrix: dict) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    cols = matrix["columns"]
    w.writerow(["# " + DISCLAIMER])
    w.writerow(["Group", "Field"] + [f"{c['supplier']} - value" for c in cols]
               + [f"{c['supplier']} - status" for c in cols] + [f"{c['supplier']} - page" for c in cols])
    for r in matrix["rows"]:
        cells = r["cells"]
        w.writerow([r["group"], r["label"]] + [c.get("value") or "" for c in cells]
                   + [("corrected" if c.get("corrected") else c.get("status") or "") for c in cells]
                   + [c.get("page") or "" for c in cells])
    w.writerow(["Assessment", "Comparability"] + [c["assessment"]["label"] for c in cols])
    w.writerow(["Assessment", "Extraction source"] + [c["source"] for c in cols])
    return buf.getvalue()


def brief_markdown(tender: dict, req: dict, matrix: dict, brief: dict, audit: list[dict]) -> str:
    cols = matrix["columns"]
    out = [f"# Bid Review Brief - {tender['name']}", "", f"> {DISCLAIMER}", "",
           f"Generated: {brief.get('updated_at') or brief.get('generated_at')} | Draft source: {brief.get('source')}"
           f" | Status: **DRAFT for reviewer** - not an award decision", "",
           "## Tender requirements",
           f"- Fleet: {req['bus_count']} buses; emergency response <= {req['emergency_response_hours']}h; "
           f"workmanship warranty >= {req['min_workmanship_warranty_months']} months; VAT {req['vat_rate_percent']}%", "",
           "## Comparison matrix (effective values; page citations)", "",
           "| Field | " + " | ".join(c["supplier"] for c in cols) + " |",
           "|---|" + "---|" * len(cols)]
    for r in matrix["rows"]:
        cells = []
        for c in r["cells"]:
            v = c.get("value") or "-"
            tag = " (corrected)" if c.get("corrected") else (" (unverified)" if c.get("status") == "unverified" else "")
            if c.get("mismatch"):
                tag = f" (declared {c.get('declared')})"
            pg = f" p.{c['page']}" if c.get("page") else ""
            cells.append(f"{v}{tag}{pg}".replace("|", "/"))
        out.append(f"| {r['label']} | " + " | ".join(cells) + " |")
    out.append("| Comparability | " + " | ".join(c["assessment"]["label"] for c in cols) + " |")
    out += ["", "## Reviewer summary", "", brief.get("summary_md") or "", "",
            "## Clarification drafts (not sent)", ""]
    for c in brief.get("clarifications") or []:
        out += [f"### {c['supplier']}", "", "```", c["body"], "```", ""]
    out += ["## Evidence appendix (approved facts)", ""]
    for b in brief.get("facts") or []:
        out.append(f"**{b['supplier']}** ({b['filename']})")
        for f in b["approved_facts"]:
            ex = f' - "{f["excerpt"]}"' if f.get("excerpt") else ""
            out.append(f"- {f['field']}: {f['value']} [p.{f['page']}; {f['source']}]{ex}")
        out.append("")
    corrections = [a for a in audit if a["action"] in ("correct", "revert")]
    out += ["## Reviewer corrections (audit log)", "", "| When | Who | Document | Field | Old | New | Reason |",
            "|---|---|---|---|---|---|---|"]
    out += [f"| {a['at']} | {a['reviewer']} | {a.get('filename') or ''} | {a['field']} | {a['old_value'] or '-'} | "
            f"{a['new_value'] or '-'} | {(a['reason'] or '').replace('|', '/')} |" for a in corrections]
    return "\n".join(out) + "\n"
