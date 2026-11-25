"use client";
import { useEffect, useRef } from "react";
import { aed, formatValue, SOURCE_LABEL, type Cell, type Matrix } from "@/lib/api";
import { Badge, Button, statusTone } from "./ui";

export type Pos = { r: number; c: number };

const ASSESS_TONE: Record<string, "ok" | "warn" | "crit" | "info"> = {
  comparable: "ok", comparable_with_questions: "info", clarify: "warn", not_comparable: "crit",
};

function CellView({ cell, field }: { cell: Cell; field: string }) {
  if (cell.status === "calculated") {
    return (
      <div className="tabular">
        <div className={cell.mismatch ? "font-semibold text-crit" : ""}>{aed(cell.value)}</div>
        {cell.mismatch && <div className="text-[11px] text-crit">Supplier declared {aed(cell.declared)}</div>}
        {cell.reviewer_corrected && <div className="text-[11px] text-brand">Reviewer: {aed(cell.reviewer_corrected)}</div>}
      </div>
    );
  }
  const v = formatValue(field, cell.value);
  return (
    <div>
      <div className={`tabular ${cell.value == null ? "text-muted" : ""} ${field === "exclusions" ? "line-clamp-2 text-xs" : ""}`}>
        {cell.value == null ? (cell.status === "missing" ? "Not stated"
          : cell.raw_value ? (cell.status === "unverified" ? <s title="Rejected: citation failed verification">{cell.raw_value}</s>
            : <span className="text-xs text-ink" title="Stated, but not as a single value">“{cell.raw_value}”</span>) : "—") : v}
      </div>
      <div className="mt-0.5 flex flex-wrap items-center gap-1">
        {cell.corrected ? <Badge t="info">corrected</Badge>
          : cell.status !== "found" && <Badge t={statusTone(cell.status)}>{cell.status}</Badge>}
        {cell.approved && <Badge t="ok" title="Approved for the brief">✓ approved</Badge>}
        {cell.issue_codes?.length ? <Badge t="crit" title={cell.issue_codes.join(", ")}>{cell.issue_codes.length} issue</Badge> : null}
        {cell.page && !cell.corrected ? <span className="text-[11px] text-muted">p.{cell.page}</span> : null}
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

  if (nC === 0) return <p className="p-6 text-muted">No processed bids yet. Upload supplier bids above.</p>;
  const req = matrix.requirements;

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <table ref={ref} role="grid" aria-label="Bid comparison" onKeyDown={onKey} data-testid="comparison-grid"
        className="w-full border-separate border-spacing-0 text-sm">
        <thead className="sticky top-0 z-10 bg-bg2 shadow-soft">
          <tr>
            <th className="w-56 border-b border-line px-3 py-2 text-left align-bottom text-xs font-normal text-muted">
              Tender: {req.bus_count} buses · ≤{req.emergency_response_hours}h response · ≥{req.min_workmanship_warranty_months}m warranty · VAT {Number(req.vat_rate_percent)}%
              <div className="mt-1"><kbd>←↑↓→</kbd> move · <kbd>Enter</kbd> evidence</div>
            </th>
            {matrix.columns.map((c) => (
              <th key={c.document_id} className="min-w-60 border-b border-l border-line px-3 py-2 text-left align-top font-normal">
                <div className="font-semibold tracking-tight">{c.supplier}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge t={ASSESS_TONE[c.assessment.status]}>{c.assessment.label}</Badge>
                  {c.source !== "llm" && <Badge t="warn" title="Not produced by a live model run in this session">{SOURCE_LABEL[c.source] ?? c.source}</Badge>}
                  {c.assessment.has_embedded_instructions && <Badge t="crit" title="Document contains instructions addressed to an AI; ignored">embedded instructions</Badge>}
                </div>
                <div className="mt-1 text-xs text-muted tabular">
                  Total AED {aed(c.effective_total)}
                  {matrix.lowest_same_scope_document_id === c.document_id && <span className="ml-1 text-ok">· lowest on same scope (info only)</span>}
                </div>
                <Button className="mt-1 !px-2 !py-0.5 text-xs" onClick={() => onApproveVerified(c.document_id)}
                  title="Approve every fact whose excerpt was found verbatim and has no flags">Approve verified facts</Button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.rows.map((row, r) => {
            const header = r === 0 || matrix.rows[r - 1].group !== row.group ? row.group : null;
            return [
              header && (
                <tr key={`g-${row.group}`}>
                  <th colSpan={nC + 1} className="border-b border-line bg-brand-soft/40 px-3 py-1.5 text-left text-[11px] font-semibold uppercase tracking-[.08em] text-gold">{header}</th>
                </tr>
              ),
              <tr key={row.field}>
                <th scope="row" className={`border-b border-line px-3 py-2 text-left align-top font-medium ${row.derived ? "text-muted italic" : ""}`}>{row.label}</th>
                {row.cells.map((cell, c) => {
                  const active = pos?.r === r && pos?.c === c;
                  return (
                    <td key={cell.document_id} role="gridcell" tabIndex={active || (!pos && r === 0 && c === 0) ? 0 : -1}
                      data-r={r} data-c={c} data-field={row.field} data-doc={cell.document_id}
                      aria-selected={active}
                      onClick={() => { setPos({ r, c }); onOpen({ r, c }); }}
                      onFocus={() => !active && setPos({ r, c })}
                      className={`cursor-pointer border-b border-l border-line px-3 py-2 align-top outline-none transition hover:bg-brand-soft/60 ${active ? "bg-brand-soft ring-2 ring-inset ring-brand" : ""} ${cell.status === "unverified" && !cell.corrected ? "bg-crit-soft" : ""}`}>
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
  );
}
