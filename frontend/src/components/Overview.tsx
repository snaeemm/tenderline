"use client";
import { ArrowRight, Check, TriangleAlert } from "lucide-react";
import { aed, type Matrix, type QueueItem } from "@/lib/api";
import { avatarColor, issueOf, LINE_NAMES, shortName } from "@/lib/issues";
import DepartureBoard, { type BoardRow } from "./DepartureBoard";
import { Button } from "./ui";
import GlowFrame from "./GlowFrame";

const STATUS: Record<string, { text: string; tone: BoardRow["tone"] }> = {
  not_comparable: { text: "Scope gap", tone: "crit" },
  clarify: { text: "Clarify", tone: "warn" },
  comparable_with_questions: { text: "Same scope", tone: "ok" },
  comparable: { text: "On track", tone: "ok" },
};

/** The review as a 3-station journey; the train sits at the current progress. */
function Journey({ stations, progress }: { stations: { label: string; sub: string; cta: React.ReactNode; done: boolean }[]; progress: number }) {
  const x = (i: number) => 8 + i * 42;
  return (
    <div className="card spot rounded-md border border-line p-5">
      <div className="mono mb-2 text-[11px] uppercase tracking-[0.2em] text-muted">Your review route</div>
      <svg viewBox="0 0 100 14" className="h-10 w-full overflow-visible" preserveAspectRatio="none" aria-hidden>
        <line x1="8" y1="7" x2="92" y2="7" stroke="var(--border-strong)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
        <line className="track-flow" x1="8" y1="7" x2={8 + 84 * progress} y2="7" stroke="var(--accent)" strokeWidth="3" vectorEffect="non-scaling-stroke"
          style={{ transition: "all 1s cubic-bezier(.2,.8,.2,1)" }} />
      </svg>
      <div className="relative -mt-[38px] h-10">
        {stations.map((s, i) => (
          <span key={i} className={`absolute top-1/2 grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] ${s.done ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--text)] bg-surface"}`}
            style={{ left: `${x(i)}%` }}>{s.done && <Check size={14} strokeWidth={3.5} />}</span>
        ))}
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${8 + 84 * progress}%`, transition: "left 1s cubic-bezier(.2,.8,.2,1)" }} aria-hidden>
          <span className="flex h-4 w-9 items-center justify-around rounded-full bg-[var(--accent)] px-1 train-glow">
            <span className="h-1.5 w-1.5 rounded-[2px] bg-[var(--on-accent)]" /><span className="h-1.5 w-1.5 rounded-[2px] bg-[var(--on-accent)]" /><span className="h-1.5 w-1.5 rounded-[2px] bg-[var(--on-accent)]" />
          </span>
        </span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-4">
        {stations.map((s, i) => (
          <div key={i} className={i === 0 ? "text-left" : i === 1 ? "text-center" : "text-right"}>
            <div className="display text-lg font-semibold ">{s.label}</div>
            <div className="mono text-xs text-muted">{s.sub}</div>
            <div className={`mt-2 flex ${i === 0 ? "justify-start" : i === 1 ? "justify-center" : "justify-end"}`}>{s.cta}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Scope drawn as stations on the supplier's line. Excluded scope = a gap in the track. */
function LineDiagram({ color, stops }: { color: string; stops: { label: string; value?: string | null }[] }) {
  const n = stops.length, pos = (i: number) => 10 + (i * 80) / (n - 1);
  return (
    <div className="relative h-20">
      <svg viewBox="0 0 100 20" className="absolute inset-x-0 top-3 h-6 w-full" preserveAspectRatio="none" aria-hidden>
        {stops.slice(0, -1).map((s, i) => {
          const broken = s.value === "excluded" || stops[i + 1].value === "excluded";
          return <line key={i} x1={pos(i)} y1="10" x2={pos(i + 1)} y2="10" stroke={broken ? "var(--danger)" : color}
            strokeWidth={broken ? 2 : 5} strokeDasharray={broken ? "2 3" : undefined} vectorEffect="non-scaling-stroke" className="bar-fill" />;
        })}
      </svg>
      {stops.map((s, i) => {
        const inc = s.value === "included", exc = s.value === "excluded";
        return (
          <div key={i} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${pos(i)}%` }} title={`${s.label}: ${s.value ?? "not stated"}`}>
            <span className="mt-3 grid h-6 w-6 place-items-center rounded-full border-[3px] text-[11px] font-black"
              style={{ borderColor: exc ? "var(--danger)" : inc ? color : "var(--warn)", background: exc ? "var(--danger)" : "var(--surface)", color: exc ? "#fff" : "var(--warn)" }}>
              {exc ? "✕" : inc ? "" : "?"}
            </span>
            <span className={`mt-1 whitespace-nowrap text-[11px] ${exc ? "font-bold text-crit" : "text-muted"}`}>{s.label}</span>
          </div>
        );
      })}
    </div>
  );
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
  const checkPct = totalQueue ? 1 - open.length / totalQueue : 1;
  const approvePct = totalFacts ? approved / totalFacts : 0;
  const progress = Math.min(1, checkPct * 0.5 + approvePct * 0.5);

  const rows: BoardRow[] = matrix.columns.map((c, i) => {
    const calc = matrix.rows.find((r) => r.field === "calc_total")?.cells.find((x) => x.document_id === c.document_id);
    const st = STATUS[c.assessment.status];
    return { line: LINE_NAMES[i % LINE_NAMES.length], color: avatarColor(i), supplier: shortName(c.supplier) + (c.supplier.split(" ").length > 2 ? " " + c.supplier.split(" ")[2].replace("LLC", "") : ""),
      total: c.effective_total ? aed(c.effective_total) : "------", status: st.text, tone: st.tone,
      note: calc?.mismatch && calc.value ? `calc ${aed(calc.value)}` : undefined };
  });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-6 px-6 py-6">
        <GlowFrame className="rise">
          <Journey progress={progress} stations={[
            { label: "Check", sub: `${totalQueue - open.length}/${totalQueue} alerts cleared`, done: open.length === 0,
              cta: open.length ? <Button variant="primary" onClick={() => onReview(open[0])} data-testid="start-review">Start <ArrowRight size={14} /></Button> : null },
            { label: "Approve", sub: `${approved}/${totalFacts} values`, done: approvePct >= 0.8, cta: <Button onClick={onApproveAll}>Approve verified</Button> },
            { label: "Brief", sub: approved ? "ready to draft" : "approve first", done: false, cta: <Button onClick={onBrief} disabled={!approved}>Open <ArrowRight size={14} /></Button> },
          ]} />
        </GlowFrame>

        <div className="rise" style={{ animationDelay: "150ms" }}>
          <DepartureBoard rows={rows} title={`Departures · totals incl. ${Number(matrix.requirements.vat_rate_percent)}% VAT`} baseDelay={250} />
        </div>

        <div className="grid gap-4 lg:grid-cols-3" data-testid="overview-cards">
          {matrix.columns.map((c, idx) => {
            const color = avatarColor(idx);
            const items = open.filter((q) => q.document_id === c.document_id);
            const alerts = [...new Map(items.map((q) => [q.code, q])).values()];
            const callouts = cell("emergency_callouts", c.document_id)?.value;
            const resp = cell("emergency_response_hours", c.document_id);
            const war = cell("workmanship_warranty_months", c.document_id)?.value;
            const st = STATUS[c.assessment.status];
            return (
              <article key={c.document_id} className="card spot rise flex flex-col overflow-hidden rounded-md border border-line" style={{ animationDelay: `${400 + idx * 120}ms` }}>
                <div className="h-[2px]" style={{ background: `linear-gradient(90deg, ${color}, transparent 85%)` }} />
                <header className="flex items-center gap-3 px-4 pb-2 pt-4">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
                  <h3 className="display truncate text-xl font-semibold" title={c.supplier}>{shortName(c.supplier)}</h3>
                </header>
                <div className="px-4 pt-3">
                  <span className={`mono text-xs font-bold uppercase tracking-wider ${st.tone === "ok" ? "text-ok" : st.tone === "warn" ? "text-warn" : "text-crit"}`}>● {c.assessment.label}</span>
                  <LineDiagram color={color} stops={[
                    { label: "Maintenance", value: cell("preventive_maintenance", c.document_id)?.value },
                    { label: "Call-outs", value: callouts },
                    { label: "Spare parts", value: cell("spare_parts", c.document_id)?.value },
                  ]} />
                </div>
                <dl className="mono grid grid-cols-3 border-y border-line text-center">
                  {[["Buses", cell("covered_bus_count", c.document_id)?.value ?? "—", false],
                    ["Response", callouts === "excluded" ? "N/A" : resp?.value ? `${resp.value}h` : resp?.raw_value ? "?" : "—", !resp?.value && callouts !== "excluded"],
                    ["Warranty", war ? `${war}mo` : "NONE", !war]].map(([k, v, bad], i) => (
                    <div key={i} className={`py-3 ${i ? "border-l border-line" : ""}`}>
                      <dd className={`text-xl font-bold ${bad ? "text-warn" : ""}`}>{v as string}</dd>
                      <dt className="text-[10px] uppercase tracking-[0.15em] text-muted">{k as string}</dt>
                    </div>
                  ))}
                </dl>
                <div className="flex flex-1 flex-col gap-1.5 p-4">
                  <div className="mono text-[10px] uppercase tracking-[0.2em] text-muted">{alerts.length ? "Service alerts" : "Good service"}</div>
                  {alerts.length === 0 && <span className="flex items-center gap-1 text-sm text-ok"><Check size={14} /> No alerts</span>}
                  {alerts.map((q) => {
                    const it = issueOf(q.code);
                    return (
                      <button key={q.code} onClick={() => onReview(q)} title={q.message}
                        className={`group flex items-center gap-2 rounded-lg border-l-[3px] px-2.5 py-1.5 text-left text-sm font-semibold transition hover:translate-x-1 ${q.severity === "critical" ? "border-crit bg-crit-soft text-crit" : "border-warn bg-warn-soft text-warn"}`}>
                        <TriangleAlert size={14} className="shrink-0" /> {it.title}
                        <ArrowRight size={13} className="ml-auto opacity-0 transition group-hover:opacity-100" />
                      </button>
                    );
                  })}
                  <button onClick={() => onCompare(c.document_id)} className="mt-auto self-end pt-2 text-xs font-semibold text-muted hover:text-ink">All details →</button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
