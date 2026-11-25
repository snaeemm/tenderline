"use client";
import type { QueueItem } from "@/lib/api";
import { issueOf } from "@/lib/issues";

export default function ReviewQueue({ items, onSelect, activeKey }:
  { items: QueueItem[]; onSelect: (i: QueueItem) => void; activeKey: string | null }) {
  const open = items.filter((i) => !i.resolved && i.severity !== "info");
  const done = items.filter((i) => i.resolved);
  const row = (i: QueueItem, k: number) => {
    const active = activeKey === `${i.document_id}:${i.field ?? "supplier_name"}`;
    const bar = i.resolved ? "border-transparent" : i.severity === "critical" ? "border-crit" : "border-warn";
    return (
      <li key={`${i.document_id}:${i.field}:${i.code}:${k}`}>
        <button data-queue-item onClick={() => onSelect(i)}
          className={`w-full border-l-[3px] px-4 py-2.5 text-left hover:bg-panel ${bar} ${active ? "bg-brand-soft" : ""} ${i.resolved ? "text-muted" : ""}`}>
          {(() => { const it = issueOf(i.code); return (
            <div className={`flex items-center gap-1.5 text-sm font-semibold ${i.resolved ? "" : i.severity === "critical" ? "text-crit" : "text-warn"}`}><it.icon size={14} />{it.title}</div>); })()}
          <div className="mt-0.5 text-xs text-muted" title={i.message}>{i.supplier.replace(/ LLC$/, "")}{i.page ? ` · p.${i.page}` : ""}</div>
        </button>
      </li>
    );
  };
  return (
    <aside aria-label="Items to review" className="flex w-80 shrink-0 flex-col border-r border-line bg-surface">
      <div className="border-b border-line px-4 py-2.5">
        <h2 className="font-semibold">To review <span className="font-normal text-muted">({open.length})</span></h2>
        
      </div>
      <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto" data-testid="review-queue">
        {open.map(row)}
        {open.length === 0 && <li className="p-4 text-sm text-ok">Nothing left to review.</li>}
        {done.length > 0 && <li className="px-4 pb-1 pt-3 text-xs font-semibold text-muted">Corrected</li>}
        {done.map(row)}
      </ul>
    </aside>
  );
}
