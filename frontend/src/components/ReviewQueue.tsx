"use client";
import type { QueueItem } from "@/lib/api";
import { Badge } from "./ui";

export default function ReviewQueue({ items, onSelect, activeKey }:
  { items: QueueItem[]; onSelect: (i: QueueItem) => void; activeKey: string | null }) {
  const open = items.filter((i) => !i.resolved && i.severity !== "info");
  const info = items.filter((i) => i.severity === "info");
  const done = items.filter((i) => i.resolved);
  const row = (i: QueueItem, k: number) => {
    const key = `${i.document_id}:${i.field}:${i.code}`;
    return (
      <li key={key + k}>
        <button data-queue-item onClick={() => onSelect(i)}
          className={`w-full border-l-2 px-3 py-2.5 text-left transition hover:bg-brand-soft ${activeKey === `${i.document_id}:${i.field}` ? "bg-brand-soft" : ""} ${i.severity === "critical" ? "border-crit" : i.severity === "warning" ? "border-warn" : "border-line"} ${i.resolved ? "opacity-60" : ""}`}>
          <div className="flex items-center gap-1.5 text-[11px] text-muted">
            <Badge t={i.resolved ? "info" : i.severity === "critical" ? "crit" : i.severity === "warning" ? "warn" : "muted"}>
              {i.resolved ? "corrected" : i.severity}
            </Badge>
            <span className="truncate">{i.supplier}</span>
            {i.page && <span className="ml-auto">p.{i.page}</span>}
          </div>
          <div className="mt-0.5 text-xs leading-snug">{i.message}</div>
        </button>
      </li>
    );
  };
  return (
    <aside aria-label="Review queue" className="glass flex w-80 shrink-0 flex-col border-r border-line">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <h2 className="text-sm font-semibold">Review queue</h2>
        <span className="text-xs text-muted">{open.length} open · <kbd>j</kbd>/<kbd>k</kbd></span>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto divide-y divide-line" data-testid="review-queue">
        {open.map(row)}
        {open.length === 0 && <li className="p-3 text-xs text-ok">No open issues.</li>}
        {info.map(row)}
        {done.length > 0 && <li className="px-3 py-1 text-[11px] uppercase tracking-wide text-muted">Corrected</li>}
        {done.map(row)}
      </ul>
    </aside>
  );
}
