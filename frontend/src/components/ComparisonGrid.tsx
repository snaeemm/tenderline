"use client";
import { useEffect, useRef } from "react";
import { aed, formatValue, type Cell, type Matrix } from "@/lib/api";
import { Dot } from "./ui";

export type Pos = { r: number; c: number };

const ASSESS: Record<string, { t: "crit" | "warn" | "ok" | "info"; text: string }> = {
  not_comparable: { t: "crit", text: "Not like-for-like: scope missing" },
  clarify: { t: "warn", text: "Needs clarification before comparing" },
  comparable_with_questions: { t: "info", text: "Same scope, some questions open" },
  comparable: { t: "ok", text: "Comparable on same scope" },
};

function CellView({ cell, field }: { cell: Cell; field: string }) {
  if (cell.status === "calculated") {
    return (
      <div className="tabular">
        <div className={cell.mismatch ? "font-semibold text-crit" : ""}>{aed(cell.value)}</div>
        {cell.mismatch && <div className="text-xs text-crit">Bid says {aed(cell.declared)}</div>}
      </div>
    );
  }
  const issue = (cell.issue_codes?.length ?? 0) > 0;
  const rejected = cell.status === "unverified" && !cell.corrected;
  const missing = cell.value == null && cell.status === "missing" && !cell.corrected;
  const unclear = cell.status === "ambiguous" && !cell.corrected;

  let text: React.ReactNode = formatValue(field, cell.value);
  if (rejected) text = <span className="text-muted">Needs checking</span>;
  else if (missing) text = <span className="text-muted">Not stated</span>;
  else if (cell.value == null && cell.raw_value) text = <span className="text-sm">“{cell.raw_value}”</span>;

  const dot = rejected || (issue && !cell.corrected) ? <Dot t="crit" title={rejected ? "Extracted value rejected" : "Has an issue"} />
    : missing || unclear ? <Dot t="warn" title={missing ? "Not stated in bid" : "Unclear in bid"} /> : null;

  return (
    <div className="flex items-start gap-2">
      <div className="mt-[7px] w-2">{dot}</div>
      <div className={`min-w-0 flex-1 tabular ${field === "exclusions" ? "line-clamp-2 text-sm" : ""}`}>
        {text}
        {cell.corrected && <span className="ml-1.5 text-xs text-brand">edited</span>}
      </div>
      <div className="flex shrink-0 items-center gap-1.5 pt-0.5 text-xs text-muted">
        {cell.page && !cell.corrected ? <span>p.{cell.page}</span> : null}
        {cell.approved && <span className="text-ok" title="Approved for the brief" aria-label="approved">✓</span>}
      </div>
    </div>
  );
}

export default function ComparisonGrid({ matrix, pos, setPos, onOpen, onApproveVerified }: {
  matrix: Matrix; pos: Pos | null; setPos: (p: Pos) => void; onOpen: (p: Pos) => void;
  onApproveVerified: (docId: string) => void;
}) {
  const ref = useRef<HTMLTableElement>(null);
  const nR = matrix.rows.length, nC = matrix.columns.length;

  useEffect(() => {
    if (!pos) return;
    ref.current?.querySelector<HTMLElement>(`[data-r="${pos.r}"][data-c="${pos.c}"]`)?.focus();
  }, [pos]);

  function onKey(e: React.KeyboardEvent) {
    if (!pos) return;
    const m: Record<string, Pos> = {
      ArrowUp: { r: Math.max(0, pos.r - 1), c: pos.c }, ArrowDown: { r: Math.min(nR - 1, pos.r + 1), c: pos.c },
      ArrowLeft: { r: pos.r, c: Math.max(0, pos.c - 1) }, ArrowRight: { r: pos.r, c: Math.min(nC - 1, pos.c + 1) },
    };
    if (m[e.key]) { e.preventDefault(); setPos(m[e.key]); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(pos); }
  }

  if (nC === 0) return <p className="p-6 text-muted">No processed bids yet. Upload supplier bids to compare them.</p>;
  const req = matrix.requirements;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <p className="border-b border-line px-4 py-2 text-xs text-muted">
        Tender asks for: {req.bus_count} buses · emergency response within {req.emergency_response_hours}h ·
        at least {req.min_workmanship_warranty_months} months warranty · VAT {Number(req.vat_rate_percent)}%.
        <span className="ml-2">Click any value to see where it came from.</span>
      </p>
      <div className="min-h-0 flex-1 overflow-auto">
        <table ref={ref} role="grid" aria-label="Bid comparison" onKeyDown={onKey} data-testid="comparison-grid"
          className="w-full border-separate border-spacing-0">
          <thead className="sticky top-0 z-10 bg-surface">
            <tr>
              <th className="w-52 border-b border-line-strong px-4 py-3 text-left align-bottom text-xs font-medium text-muted">Field</th>
              {matrix.columns.map((c) => {
                const a = ASSESS[c.assessment.status];
                return (
                  <th key={c.document_id} className="min-w-56 border-b border-l border-line border-b-line-strong px-4 py-3 text-left align-top font-normal">
                    <div className="font-semibold">{c.supplier}</div>
                    <div className="mt-1 flex items-center gap-1.5 text-xs"><Dot t={a.t} title={a.text} />
                      <span className={a.t === "crit" ? "text-crit" : a.t === "warn" ? "text-warn" : "text-muted"}>{a.text}</span></div>
                    <div className="mt-2 text-xs text-muted">Total incl. VAT</div>
                    <div className="tabular text-base font-semibold">AED {aed(c.effective_total)}</div>
                    {matrix.lowest_same_scope_document_id === c.document_id &&
                      <div className="text-xs text-muted">Lowest of the like-for-like bids</div>}
                    <button onClick={() => onApproveVerified(c.document_id)}
                      className="mt-2 text-xs font-medium text-brand hover:underline"
                      title="Approve every value that was found word-for-word in the PDF and has no problems">
                      Approve verified facts
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((row, r) => {
              const header = r === 0 || matrix.rows[r - 1].group !== row.group ? row.group : null;
              return [
                header && (
                  <tr key={`g-${row.group}`}>
                    <th colSpan={nC + 1} className="border-b border-line bg-panel px-4 pb-1.5 pt-4 text-left text-xs font-semibold text-muted">{header}</th>
                  </tr>
                ),
                <tr key={row.field}>
                  <th scope="row" className={`border-b border-line px-4 py-2.5 text-left align-top text-sm font-medium ${row.derived ? "font-normal text-muted" : ""}`}>{row.label}</th>
                  {row.cells.map((cell, c) => {
                    const active = pos?.r === r && pos?.c === c;
                    return (
                      <td key={cell.document_id} role="gridcell" tabIndex={active || (!pos && r === 0 && c === 0) ? 0 : -1}
                        data-r={r} data-c={c} data-field={row.field} data-doc={cell.document_id} aria-selected={active}
                        onClick={() => { setPos({ r, c }); onOpen({ r, c }); }}
                        onFocus={() => !active && setPos({ r, c })}
                        className={`cursor-pointer border-b border-l border-line px-4 py-2.5 align-top outline-none hover:bg-panel ${active ? "bg-brand-soft shadow-[inset_0_0_0_2px_var(--accent)]" : ""}`}>
                        <CellView cell={cell} field={row.field} />
                      </td>
                    );
                  })}
                </tr>,
              ];
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-line px-4 py-1.5 text-[11px] text-muted">
        Keyboard: <kbd>↑↓←→</kbd> move · <kbd>Enter</kbd> open source · <kbd>j</kbd>/<kbd>k</kbd> next item to review
      </p>
    </div>
  );
}
