"use client";
import type { QueueItem } from "@/lib/api";
import { issueOf, shortName } from "@/lib/issues";

export default function ReviewQueue({ items, onSelect, activeKey, colorOf }:
  { items: QueueItem[]; onSelect: (i: QueueItem) => void; activeKey: string | null; colorOf: (docId: string) => string }) {
  const open = items.filter((i) => !i.resolved && i.severity !== "info");
  const done = items.filter((i) => i.resolved);
  const row = (i: QueueItem, k: number) => {
    const active = activeKey === `${i.document_id}:${i.field ?? "supplier_name"}`;
    const it = issueOf(i.code);
    const tone = i.resolved ? "text-muted" : i.severity === "critical" ? "text-crit" : "text-warn";
    return (
      <li key={`${i.document_id}:${i.field}:${i.code}:${k}`}>
        <button data-queue-item onClick={() => onSelect(i)} title={i.message}
          className={`group relative w-full px-4 py-3 text-left transition-colors hover:bg-panel ${active ? "bg-brand-soft" : ""}`}>
          {active && <span className="absolute inset-y-0 left-0 w-[3px] bg-[var(--accent)] shadow-[0_0_12px_var(--accent)]" />}
          <div className={`flex items-center gap-2 text-sm font-bold ${tone}`}>
            <it.icon size={15} className="shrink-0" />{it.title}
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted">
            <span className="h-2 w-2 rounded-full" style={{ background: colorOf(i.document_id) }} />
            {shortName(i.supplier)}{i.page ? <span className="mono">· P.{i.page}</span> : null}
          </div>
        </button>
      </li>
    );
  };
  return (
    <aside aria-label="Service alerts" className="flex w-72 shrink-0 flex-col border-r border-line bg-surface">
      <div className="flex items-baseline justify-between border-b border-line px-4 py-3">
        <h2 className="display text-base font-extrabold uppercase">Service alerts</h2>
        <span className="mono rounded-sm bg-crit-soft px-1.5 text-xs font-bold text-crit">{open.length}</span>
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto" data-testid="review-queue">
        {open.map(row)}
        {open.length === 0 && <li className="p-4 text-sm font-semibold text-ok">All clear.</li>}
        {done.length > 0 && <li className="mono px-4 pb-1 pt-4 text-[10px] uppercase tracking-[0.2em] text-muted">Resolved</li>}
        {done.map(row)}
      </ul>
    </aside>
  );
}
