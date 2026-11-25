"use client";
import { aed, type Matrix, type QueueItem } from "@/lib/api";
import { Button } from "./ui";
import CountUp from "./CountUp";

const VERDICT: Record<string, { strip: string; icon: string; cls: string; text: string; help: string }> = {
  not_comparable: { strip: "linear-gradient(90deg, var(--danger), #ff7a45)", icon: "✕", cls: "text-crit", text: "Not like-for-like", help: "Leaves out part of the required scope, so its price can't be compared directly." },
  clarify: { strip: "linear-gradient(90deg, #f0a020, #ffd166)", icon: "!", cls: "text-warn", text: "Clarify before comparing", help: "Scope looks complete, but figures need confirming with the supplier." },
  comparable_with_questions: { strip: "linear-gradient(90deg, #163f86, #5b8def)", icon: "✓", cls: "text-ok", text: "Same scope, questions open", help: "Prices the full scope. Some terms are missing or unclear." },
  comparable: { strip: "linear-gradient(90deg, var(--ok), #6fd39b)", icon: "✓", cls: "text-ok", text: "Comparable", help: "Prices the full scope with no open issues." },
};

function scopeMark(v: string | null | undefined) {
  if (v === "included") return <span className="font-semibold text-ok" aria-label="included">✓ Included</span>;
  if (v === "excluded") return <span className="font-semibold text-crit" aria-label="excluded">✕ Excluded</span>;
  return <span className="font-semibold text-warn" aria-label="not stated">? Not stated</span>;
}

export default function Overview({ matrix, queue, onReview, onApproveAll, onBrief, onCompare }: {
  matrix: Matrix; queue: QueueItem[];
  onReview: (item?: QueueItem) => void; onApproveAll: () => void; onBrief: () => void; onCompare: (docId: string) => void;
}) {
  const open = queue.filter((q) => !q.resolved && q.severity !== "info");
  const totalQueue = queue.filter((q) => q.severity !== "info").length;
  const factRows = matrix.rows.filter((r) => !r.derived);
  const totalFacts = factRows.length * matrix.columns.length;
  const approved = factRows.reduce((n, r) => n + r.cells.filter((c) => c.approved).length, 0);
  const cell = (field: string, docId: string) => matrix.rows.find((r) => r.field === field)?.cells.find((c) => c.document_id === docId);

  const steps = [
    { n: 1, title: "Check flagged values", detail: open.length ? `${open.length} items need a decision` : "All flagged items handled",
      done: open.length === 0, pct: totalQueue ? 1 - open.length / totalQueue : 1, action: open.length ? <Button variant="primary" onClick={() => onReview(open[0])} data-testid="start-review">Start reviewing</Button> : null },
    { n: 2, title: "Approve facts for the brief", detail: `${approved} of ${totalFacts} values approved`,
      done: approved > 0 && approved >= totalFacts * 0.8, pct: totalFacts ? approved / totalFacts : 0, action: <Button onClick={onApproveAll} variant={open.length ? "secondary" : "primary"}>Approve all verified values</Button> },
    { n: 3, title: "Draft the review brief", detail: approved ? "Uses approved values only" : "Approve some values first",
      done: false, pct: 0, action: <Button onClick={onBrief} disabled={!approved}>Go to brief</Button> },
  ];

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl px-6 py-6">
        <ol className="shadow-soft grid gap-px overflow-hidden rounded-sm border border-line bg-line md:grid-cols-3" aria-label="Review steps">
          {steps.map((s) => (
            <li key={s.n} className="rise flex flex-col gap-2 bg-surface p-5" style={{ animationDelay: `${s.n * 80}ms` }}>
              <div className="flex items-center gap-2">
                <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${s.done ? "bg-ok text-white" : "border-2 border-ink text-ink"}`}>
                  {s.done ? "✓" : s.n}
                </span>
                <h2 className="text-lg font-semibold uppercase">{s.title}</h2>
              </div>
              <p className="text-sm text-muted">{s.detail}</p>
              <div className="h-1.5 overflow-hidden rounded-full bg-panel"><div className="bar-fill h-full rounded-full" style={{ width: `${Math.round(s.pct * 100)}%`, background: s.done ? "var(--ok)" : "linear-gradient(90deg, var(--brand-red), #f0a020)" }} /></div>
              <div className="mt-auto">{s.action}</div>
            </li>
          ))}
        </ol>

        <h2 className="mt-8 text-xl font-semibold uppercase">Bids at a glance</h2>
        <p className="text-sm text-muted">
          Tender asks for {matrix.requirements.bus_count} buses, emergency response within {matrix.requirements.emergency_response_hours} hours and at
          least {matrix.requirements.min_workmanship_warranty_months} months warranty. Totals include {Number(matrix.requirements.vat_rate_percent)}% VAT.
        </p>

        <div className="mt-4 grid gap-4 lg:grid-cols-3" data-testid="overview-cards">
          {matrix.columns.map((c, idx) => {
            const v = VERDICT[c.assessment.status];
            const items = open.filter((q) => q.document_id === c.document_id);
            const resp = cell("emergency_response_hours", c.document_id);
            const war = cell("workmanship_warranty_months", c.document_id);
            const parts = cell("parts_warranty_months", c.document_id);
            const buses = cell("covered_bus_count", c.document_id);
            const calcTotal = matrix.rows.find((r) => r.field === "calc_total")?.cells.find((x) => x.document_id === c.document_id);
            return (
              <article key={c.document_id} className="card rise flex flex-col overflow-hidden rounded-sm border border-line" style={{ animationDelay: `${250 + idx * 120}ms` }}>
                <div className="h-1" style={{ background: v.strip }} />
                <header className="border-b border-line p-4">
                  <h3 className="display text-xl font-semibold leading-tight">{c.supplier}</h3>
                  <p className={`mt-1 flex items-center gap-1.5 text-sm font-semibold ${v.cls}`}>
                    <span aria-hidden className="grid h-4 w-4 place-items-center rounded-full border border-current text-[10px]">{v.icon}</span>{v.text}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{v.help}</p>
                </header>
                <div className="border-b border-line p-4">
                  <div className="text-xs text-muted">Total incl. VAT (as stated)</div>
                  <div className="display tabular text-3xl font-semibold">AED {c.effective_total ? <CountUp value={Number(c.effective_total)} format={(n) => aed(n.toFixed(2))} /> : "—"}</div>
                  {calcTotal?.mismatch && <div className="text-sm text-crit">! Our calculation gives AED {aed(calcTotal.value)}</div>}
                  {matrix.lowest_same_scope_document_id === c.document_id && <div className="text-xs text-muted">Lowest of the like-for-like bids</div>}
                </div>
                <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 border-b border-line p-4 text-sm">
                  <dt className="text-muted">Preventive maintenance</dt><dd>{scopeMark(cell("preventive_maintenance", c.document_id)?.value)}</dd>
                  <dt className="text-muted">Emergency call-outs</dt><dd>{scopeMark(cell("emergency_callouts", c.document_id)?.value)}</dd>
                  <dt className="text-muted">Spare parts</dt><dd>{scopeMark(cell("spare_parts", c.document_id)?.value)}</dd>
                  <dt className="text-muted">Buses covered</dt><dd className="tabular">{buses?.value ?? "—"}</dd>
                  <dt className="text-muted">Emergency response</dt><dd className="tabular">{cell("emergency_callouts", c.document_id)?.value === "excluded" ? "N/A (call-outs excluded)" : resp?.value ? `${resp.value} h` : resp?.raw_value ? <span className="font-semibold text-warn">Unclear</span> : "Not stated"}</dd>
                  <dt className="text-muted">Workmanship warranty</dt><dd className={`tabular ${war?.value ? "" : "font-semibold text-warn"}`}>{war?.value ? `${war.value} months` : "Not stated"}</dd>
                  <dt className="text-muted">Parts warranty</dt><dd className={`tabular ${parts?.value ? "" : "font-semibold text-warn"}`}>{parts?.value ? `${parts.value} months` : "Not stated"}</dd>
                </dl>
                <div className="flex flex-1 flex-col p-4">
                  <div className="text-sm font-semibold">{items.length ? `${items.length} to check` : "Nothing to check"}</div>
                  <ul className="mt-1 space-y-1">
                    {items.slice(0, 3).map((q, i) => (
                      <li key={i}>
                        <button onClick={() => onReview(q)} className="text-left text-sm text-brand hover:underline">
                          <span className={q.severity === "critical" ? "text-crit" : "text-warn"} aria-hidden>{q.severity === "critical" ? "● " : "○ "}</span>
                          {q.message.length > 90 ? q.message.slice(0, 88) + "…" : q.message}
                        </button>
                      </li>
                    ))}
                    {items.length > 3 && <li className="text-xs text-muted">and {items.length - 3} more</li>}
                  </ul>
                  <div className="mt-auto pt-4"><Button onClick={() => onCompare(c.document_id)}>Open full details</Button></div>
                </div>
              </article>
            );
          })}
        </div>
        <p className="mt-4 text-xs text-muted">Tenderline highlights differences and checks the arithmetic. It does not rank bids or recommend an award.</p>
      </div>
    </div>
  );
}
