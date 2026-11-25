"use client";
import { Check, X, CircleHelp } from "lucide-react";
import { useEffect, useRef } from "react";
import { aed, formatValue, type Cell, type Matrix } from "@/lib/api";
import { avatarColor, shortName } from "@/lib/issues";

export type Pos = { r: number; c: number };

const STATUS: Record<string, { text: string; cls: string }> = {
  not_comparable: { text: "Scope gap", cls: "bg-crit-soft text-crit" },
  clarify: { text: "Clarify", cls: "bg-warn-soft text-warn" },
  comparable_with_questions: { text: "Same scope", cls: "bg-ok-soft text-ok" },
  comparable: { text: "On track", cls: "bg-ok-soft text-ok" },
};
const SCOPE = new Set(["preventive_maintenance", "emergency_callouts", "spare_parts"]);
const NUMERIC = new Set(["covered_bus_count", "emergency_response_hours", "workmanship_warranty_months", "parts_warranty_months",
  "bid_validity_days", "base_price_aed", "vat_rate_percent", "vat_amount_aed", "total_price_aed", "bid_reference"]);
const UNIT: Record<string, string> = { emergency_response_hours: "h", workmanship_warranty_months: " mo", parts_warranty_months: " mo", bid_validity_days: " days" };

function CellView({ cell, field }: { cell: Cell; field: string }) {
  if (cell.status === "calculated") {
    return (
      <div className="mono">
        <div className={`text-[15px] font-bold ${cell.mismatch ? "text-crit" : "text-muted"}`}>{aed(cell.value)}</div>
        {cell.mismatch && <div className="text-[11px] text-crit">Bid says {aed(cell.declared)}</div>}
      </div>
    );
  }
  const rejected = cell.status === "unverified" && !cell.corrected;
  const missing = cell.value == null && cell.status === "missing" && !cell.corrected;
  const issue = (cell.issue_codes?.length ?? 0) > 0 && !cell.corrected;

  let body: React.ReactNode;
  if (SCOPE.has(field) && !rejected) {
    const v = cell.value;
    body = v === "included" ? <span className="flex items-center gap-1.5 font-semibold text-ok"><Check size={15} strokeWidth={3} />Included</span>
      : v === "excluded" ? <span className="flex items-center gap-1.5 font-bold text-crit"><X size={15} strokeWidth={3} />Excluded</span>
      : <span className="flex items-center gap-1.5 font-semibold text-warn"><CircleHelp size={15} />Not stated</span>;
  } else if (rejected) body = <span className="font-semibold text-crit">Needs checking</span>;
  else if (missing) body = <span className="font-semibold text-warn">Not stated</span>;
  else if (cell.value == null && cell.raw_value) body = <span className="text-sm text-warn">“{cell.raw_value}”</span>;
  else body = (
    <span className={NUMERIC.has(field) ? "mono text-[15px] font-bold" : field === "exclusions" ? "line-clamp-2 text-sm" : "font-medium"}>
      {formatValue(field, cell.value)}{UNIT[field] && cell.value != null ? UNIT[field] : ""}
    </span>
  );

  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        {body}
        {cell.corrected && <span className="mono ml-2 rounded-lg bg-brand-soft px-1 text-[10px] font-bold uppercase text-[var(--accent)]">edited</span>}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {issue && <span className="h-2 w-2 rounded-full bg-crit shadow-[0_0_8px_var(--danger)]" title="Has a service alert" />}
        {cell.page && !cell.corrected ? <span className="mono rounded border border-line px-1 text-[10px] text-muted opacity-0 transition group-hover/cell:opacity-100">p.{cell.page}</span> : null}
        {cell.approved && <span className="grid h-4 w-4 place-items-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]" title="Approved for the brief" aria-label="approved"><Check size={11} strokeWidth={3.5} /></span>}
      </div>
    </div>
  );
}

export default function ComparisonGrid({ matrix, pos, setPos, onOpen, onApproveVerified, focusDoc }: {
  matrix: Matrix; pos: Pos | null; setPos: (p: Pos) => void; onOpen: (p: Pos) => void;
  onApproveVerified: (docId: string) => void; focusDoc?: string | null;
}) {
  const ref = useRef<HTMLTableElement>(null);
  const nR = matrix.rows.length, nC = matrix.columns.length;

  useEffect(() => {
    if (!pos) return;
    ref.current?.querySelector<HTMLElement>(`[data-r="${pos.r}"][data-c="${pos.c}"]`)?.focus();
  }, [pos]);
  useEffect(() => {
    if (!focusDoc) return;
    ref.current?.querySelector<HTMLElement>(`th[data-col="${focusDoc}"]`)?.scrollIntoView({ inline: "center", behavior: "smooth", block: "nearest" });
  }, [focusDoc]);

  function onKey(e: React.KeyboardEvent) {
    if (!pos) return;
    const m: Record<string, Pos> = {
      ArrowUp: { r: Math.max(0, pos.r - 1), c: pos.c }, ArrowDown: { r: Math.min(nR - 1, pos.r + 1), c: pos.c },
      ArrowLeft: { r: pos.r, c: Math.max(0, pos.c - 1) }, ArrowRight: { r: pos.r, c: Math.min(nC - 1, pos.c + 1) },
    };
    if (m[e.key]) { e.preventDefault(); setPos(m[e.key]); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(pos); }
  }

  const differs = (row: Matrix["rows"][number]) => {
    if (row.derived || row.field === "supplier_name" || row.field === "bid_reference") return false;
    const vals = row.cells.map((c) => (c.value == null ? "∅" : String(c.value).toLowerCase()));
    return new Set(vals).size > 1;
  };
  if (nC === 0) return <p className="p-6 text-muted">No processed bids yet. Upload supplier bids to compare them.</p>;
  const req = matrix.requirements;
  const reqChips = [`${req.bus_count} buses`, `≤ ${req.emergency_response_hours}h response`, `≥ ${req.min_workmanship_warranty_months} mo warranty`, `VAT ${Number(req.vat_rate_percent)}%`];

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2">
        <span className="mono text-[10px] uppercase tracking-[0.2em] text-muted">Tender requires</span>
        {reqChips.map((c) => <span key={c} className="mono rounded-lg border border-line bg-panel px-2 py-0.5 text-xs">{c}</span>)}
        <span className="ml-auto text-xs text-muted">Click any value to see its source</span>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <table ref={ref} role="grid" aria-label="Bid comparison" onKeyDown={onKey} data-testid="comparison-grid"
          className="w-full border-separate border-spacing-0">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="w-52 border-b border-line bg-surface px-4 py-3 text-left align-bottom">
                <span className="mono text-[10px] uppercase tracking-[0.2em] text-muted">Field</span>
              </th>
              {matrix.columns.map((c, i) => {
                const color = avatarColor(i), st = STATUS[c.assessment.status];
                const focused = focusDoc === c.document_id;
                return (
                  <th key={c.document_id} data-col={c.document_id}
                    className={`min-w-60 border-b border-l border-line bg-surface p-0 text-left align-top font-normal ${focused ? "shadow-[inset_0_0_0_2px_var(--accent)]" : ""}`}>
                    <div className="h-[2px]" style={{ background: `linear-gradient(90deg, ${color}, transparent 85%)` }} />
                    <div className="flex items-center gap-2 px-4 pb-1 pt-3">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
                      <span className="display truncate text-[15px] font-semibold" title={c.supplier}>{shortName(c.supplier)}</span>
                    </div>
                    <div className="px-4 py-3">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${st.cls}`}>{st.text}</span>
                      <div className="mono mt-1.5 whitespace-nowrap text-lg font-bold text-[var(--flap-text)] [text-shadow:0_0_10px_rgba(255,190,40,.35)]">{aed(c.effective_total)}</div>
                      <div className="mono text-[10px] uppercase tracking-wider text-muted">AED incl. VAT</div>
                      <button onClick={() => onApproveVerified(c.document_id)}
                        className="mt-2 flex items-center gap-1 whitespace-nowrap text-xs font-medium text-muted transition hover:text-[var(--accent)]"
                        title="Approve every value found word-for-word in the PDF with no alerts"><Check size={12} strokeWidth={3} />Approve verified facts</button>
                    </div>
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
                    <th colSpan={nC + 1} className="border-b border-line bg-bg px-4 pb-2 pt-5 text-left">
                      <span className="display text-gradient text-base font-semibold">{header}</span>
                    </th>
                  </tr>
                ),
                <tr key={row.field} className="group">
                  <th scope="row" className={`border-b border-line bg-surface px-5 py-3.5 text-left align-top text-sm font-medium group-hover:bg-panel ${row.derived ? "font-normal italic text-muted" : ""}`}>
                    <span className="flex items-start gap-2">{row.label}
                      {differs(row) && <span className="mono mt-0.5 shrink-0 rounded-full bg-brand-soft px-1.5 text-[10px] text-[var(--accent)]" title="Suppliers differ on this line">differs</span>}
                    </span>
                  </th>
                  {row.cells.map((cell, c) => {
                    const active = pos?.r === r && pos?.c === c;
                    const alarm = (cell.status === "unverified" && !cell.corrected) || cell.mismatch;
                    return (
                      <td key={cell.document_id} role="gridcell" tabIndex={active || (!pos && r === 0 && c === 0) ? 0 : -1}
                        data-r={r} data-c={c} data-field={row.field} data-doc={cell.document_id} aria-selected={active}
                        onClick={() => { setPos({ r, c }); onOpen({ r, c }); }}
                        onFocus={() => !active && setPos({ r, c })}
                        className={`group/cell cursor-pointer border-b border-l border-line px-5 py-3.5 align-top outline-none transition-colors group-hover:bg-panel
                          ${alarm ? "bg-crit-soft" : "bg-surface"}
                          ${active ? "!bg-brand-soft shadow-[inset_0_0_0_2px_var(--accent),0_0_24px_-6px_rgba(255,176,0,.5)]" : ""}
                          ${focusDoc === cell.document_id && !active ? "shadow-[inset_2px_0_0_var(--accent),inset_-2px_0_0_var(--accent)]" : ""}`}>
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
      <div className="mono flex gap-4 border-t border-line px-4 py-1.5 text-[10px] uppercase tracking-wider text-muted">
        <span><kbd>↑↓←→</kbd> move</span><span><kbd>Enter</kbd> source</span><span><kbd>j</kbd>/<kbd>k</kbd> next alert</span><span><kbd>Esc</kbd> close</span>
      </div>
    </div>
  );
}
