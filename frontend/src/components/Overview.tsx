"use client";
import { ArrowRight, Bus, Check, Clock, FileText, ListChecks, ShieldCheck, Siren, Wrench, X, CircleHelp, type LucideIcon } from "lucide-react";
import { aed, type Matrix, type QueueItem } from "@/lib/api";
import { avatarColor, initials, issueOf, shortName } from "@/lib/issues";
import CountUp from "./CountUp";
import { Button } from "./ui";

const VERDICT: Record<string, { label: string; color: string; bg: string }> = {
  not_comparable: { label: "Not like-for-like", color: "var(--danger)", bg: "var(--danger-soft)" },
  clarify: { label: "Clarify first", color: "var(--warn)", bg: "var(--warn-soft)" },
  comparable_with_questions: { label: "Same scope", color: "var(--ok)", bg: "var(--ok-soft)" },
  comparable: { label: "Comparable", color: "var(--ok)", bg: "var(--ok-soft)" },
};

function ScopeTile({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value?: string | null }) {
  const ok = value === "included", no = value === "excluded";
  const Mark = ok ? Check : no ? X : CircleHelp;
  const color = ok ? "var(--ok)" : no ? "var(--danger)" : "var(--warn)";
  return (
    <div title={`${label}: ${value ?? "not stated"}`} className="flex flex-1 flex-col items-center gap-1 rounded-sm border border-line px-2 py-2.5"
      style={{ background: ok ? "transparent" : no ? "var(--danger-soft)" : "var(--warn-soft)" }}>
      <div className="relative">
        <Icon size={20} strokeWidth={1.8} className="text-muted" />
        <span className="absolute -right-2 -top-1.5 grid h-4 w-4 place-items-center rounded-full text-white" style={{ background: color }}>
          <Mark size={11} strokeWidth={3} />
        </span>
      </div>
      <span className="text-[11px] leading-tight text-muted">{label}</span>
    </div>
  );
}

function Stat({ icon: Icon, value, label, bad }: { icon: LucideIcon; value: string; label: string; bad?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Icon size={16} className={bad ? "text-warn" : "text-muted"} />
      <div>
        <div className={`display text-lg font-semibold leading-none ${bad ? "text-warn" : ""}`}>{value}</div>
        <div className="text-[11px] text-muted">{label}</div>
      </div>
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
  const totals = matrix.columns.map((c) => Number(c.effective_total ?? 0));
  const max = Math.max(...totals, 1);

  const steps = [
    { icon: ListChecks, title: "Check", big: `${totalQueue - open.length}/${totalQueue}`, pct: totalQueue ? 1 - open.length / totalQueue : 1,
      done: open.length === 0, cta: open.length ? <Button variant="primary" onClick={() => onReview(open[0])} data-testid="start-review">Start <ArrowRight size={14} /></Button> : null },
    { icon: ShieldCheck, title: "Approve", big: `${approved}/${totalFacts}`, pct: totalFacts ? approved / totalFacts : 0,
      done: approved >= totalFacts * 0.8, cta: <Button onClick={onApproveAll}>Approve verified</Button> },
    { icon: FileText, title: "Brief", big: approved ? "Ready" : "—", pct: 0, done: false,
      cta: <Button onClick={onBrief} disabled={!approved}>Open <ArrowRight size={14} /></Button> },
  ];

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-6 px-6 py-6">
        <ol className="grid gap-3 md:grid-cols-3" aria-label="Review steps">
          {steps.map((s, i) => (
            <li key={s.title} className="card rise flex items-center gap-4 rounded-sm border border-line p-4" style={{ animationDelay: `${i * 80}ms` }}>
              <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${s.done ? "bg-ok text-white" : "bg-brand-soft text-brand"}`}>
                {s.done ? <Check size={20} strokeWidth={3} /> : <s.icon size={20} />}
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">{i + 1}. {s.title}</span>
                <div className="display text-2xl font-semibold leading-none">{s.big}</div>
                <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-panel">
                  <div className="bar-fill h-full rounded-full" style={{ width: `${Math.round(s.pct * 100)}%`, background: s.done ? "var(--ok)" : "linear-gradient(90deg, var(--brand-red), #f0a020)" }} />
                </div>
              </div>
              <div className="shrink-0">{s.cta}</div>
            </li>
          ))}
        </ol>

        <section className="card rise rounded-sm border border-line p-5" style={{ animationDelay: "200ms" }}>
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-semibold uppercase">Total price</h2>
            <span className="text-xs text-muted">AED incl. {Number(matrix.requirements.vat_rate_percent)}% VAT, as stated</span>
          </div>
          <div className="mt-4 space-y-3">
            {matrix.columns.map((c, i) => {
              const v = VERDICT[c.assessment.status];
              const t = Number(c.effective_total ?? 0);
              const calc = matrix.rows.find((r) => r.field === "calc_total")?.cells.find((x) => x.document_id === c.document_id);
              return (
                <div key={c.document_id} className="grid grid-cols-[150px_1fr_150px] items-center gap-3">
                  <div className="flex items-center gap-2 truncate text-sm font-medium" title={c.supplier}>
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: avatarColor(i) }} />{c.supplier.replace(/ LLC$/, "")}
                  </div>
                  <div className="relative h-7 rounded-sm bg-panel">
                    <div className="bar-fill absolute inset-y-0 left-0 rounded-sm" style={{ width: `${(t / max) * 100}%`, background: v.color, opacity: 0.85, animationDelay: `${300 + i * 120}ms` }} />
                    {calc?.mismatch && calc.value && (
                      <div className="absolute -inset-y-1 w-0.5 bg-ink" style={{ left: `${(Number(calc.value) / max) * 100}%` }}
                        title={`Our calculation: AED ${aed(calc.value)}`} />
                    )}
                    <span className="absolute inset-y-0 left-2 flex items-center text-xs font-semibold text-white">{v.label}</span>
                  </div>
                  <div className="display tabular text-right text-lg font-semibold">{t ? <CountUp value={t} format={(n) => aed(n.toFixed(2))} /> : "—"}</div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-muted">Black tick: our calculation, where it differs.</p>
        </section>

        <div className="grid gap-4 lg:grid-cols-3" data-testid="overview-cards">
          {matrix.columns.map((c, idx) => {
            const v = VERDICT[c.assessment.status];
            const items = open.filter((q) => q.document_id === c.document_id);
            const callouts = cell("emergency_callouts", c.document_id)?.value;
            const resp = cell("emergency_response_hours", c.document_id);
            const war = cell("workmanship_warranty_months", c.document_id)?.value;
            const buses = cell("covered_bus_count", c.document_id)?.value;
            const codes = [...new Map(items.map((q) => [q.code, q])).values()];
            return (
              <article key={c.document_id} className="card rise flex flex-col overflow-hidden rounded-sm border border-line" style={{ animationDelay: `${350 + idx * 120}ms` }}>
                <div className="h-1" style={{ background: v.color }} />
                <header className="flex items-center gap-3 p-4">
                  <span className="display grid h-11 w-11 shrink-0 place-items-center rounded-full text-lg font-bold text-white" style={{ background: avatarColor(idx) }}>
                    {initials(c.supplier)}
                  </span>
                  <div className="min-w-0">
                    <h3 className="display truncate text-xl font-semibold leading-tight" title={c.supplier}>{shortName(c.supplier)}</h3>
                    <span className="mt-0.5 inline-block rounded-full px-2 py-px text-xs font-semibold" style={{ color: v.color, background: v.bg }}>{v.label}</span>
                  </div>
                </header>

                <div className="flex gap-2 px-4">
                  <ScopeTile icon={Wrench} label="Maintenance" value={cell("preventive_maintenance", c.document_id)?.value} />
                  <ScopeTile icon={Siren} label="Call-outs" value={callouts} />
                  <ScopeTile icon={ListChecks} label="Spare parts" value={cell("spare_parts", c.document_id)?.value} />
                </div>

                <div className="grid grid-cols-3 gap-2 px-4 py-4">
                  <Stat icon={Bus} value={buses ?? "—"} label="buses" />
                  <Stat icon={Clock} value={callouts === "excluded" ? "N/A" : resp?.value ? `${resp.value}h` : resp?.raw_value ? "Unclear" : "—"} label="response" bad={!resp?.value && callouts !== "excluded"} />
                  <Stat icon={ShieldCheck} value={war ? `${war}m` : "None"} label="warranty" bad={!war} />
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-1.5 border-t border-line p-4">
                  {codes.length === 0 && <span className="flex items-center gap-1 text-sm text-ok"><Check size={14} /> Nothing to check</span>}
                  {codes.map((q) => {
                    const it = issueOf(q.code);
                    return (
                      <button key={q.code} onClick={() => onReview(q)} title={q.message}
                        className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:-translate-y-px ${q.severity === "critical" ? "border-crit/30 bg-crit-soft text-crit" : "border-warn/30 bg-warn-soft text-warn"}`}>
                        <it.icon size={13} /> {it.title}
                      </button>
                    );
                  })}
                  <button onClick={() => onCompare(c.document_id)} className="ml-auto flex items-center gap-1 text-xs font-medium text-brand hover:underline">
                    Details <ArrowRight size={12} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
