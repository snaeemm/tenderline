"use client";
import { useEffect, useMemo, useState } from "react";
import type { QueueItem } from "@/lib/api";
import EvidenceDrawer from "./EvidenceDrawer";
import { Button } from "./ui";

/** Guided, one-item-at-a-time review of everything flagged. */
export default function ReviewFlow({ tenderId, items, startAt = 0, onExit, onChanged, refreshKey }: {
  tenderId: string; items: QueueItem[]; startAt?: number; onExit: () => void; onChanged: () => void; refreshKey: number;
}) {
  // Freeze the list when the flow starts so items don't jump around as they're resolved.
  const list = useMemo(() => items, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(Math.min(startAt, Math.max(0, list.length - 1)));
  const [handled, setHandled] = useState<Record<number, string>>({});
  const [dir, setDir] = useState(1);
  const item = list[i];
  const finished = Object.keys(handled).length;

  const go = (n: number) => { setDir(n > i ? 1 : -1); setI(Math.max(0, Math.min(list.length, n))); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea")) return;
      if (e.key === "ArrowRight" || e.key === "n") go(i + 1);
      if (e.key === "ArrowLeft" || e.key === "p") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const done = i >= list.length;
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-surface" data-testid="review-flow">
      <div className="border-b border-line px-6 py-3">
        <div className="flex items-center gap-4">
          <h2 className="text-xl font-semibold uppercase">Review flagged items</h2>
          <span className="tabular text-sm text-muted">{done ? `${list.length} of ${list.length}` : `${i + 1} of ${list.length}`} · {finished} handled</span>
          <div className="ml-auto flex gap-2">
            <Button onClick={() => go(i - 1)} disabled={i === 0}>← Previous</Button>
            {!done && <Button onClick={() => { setHandled({ ...handled, [i]: handled[i] ?? "skipped" }); go(i + 1); }} data-testid="flow-next">Skip / next →</Button>}
            <Button variant="ghost" onClick={onExit}>Exit review</Button>
          </div>
        </div>
        <div className="mt-3 flex gap-1" aria-hidden>
          {list.map((q, k) => (
            <button key={k} onClick={() => go(k)} title={q.message}
              className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${k === i ? "scale-y-150 bg-signal" : handled[k] === "approve" || handled[k] === "correct" ? "bg-ok" : handled[k] ? "bg-line-strong" : q.severity === "critical" ? "bg-crit/40" : "bg-warn/40"}`} />
          ))}
        </div>
      </div>

      {done ? (
        <div className="rise grid flex-1 place-items-center p-10 text-center">
          <div>
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-ok text-3xl text-white">✓</div>
            <h3 className="mt-4 text-3xl font-semibold uppercase">Review pass complete</h3>
            <p className="mt-1 text-muted">{finished} of {list.length} items handled. Skipped items stay in the queue.</p>
            <div className="mt-5 flex justify-center gap-2">
              <Button variant="primary" onClick={onExit}>Back to overview</Button>
              <Button onClick={() => go(0)}>Go through again</Button>
            </div>
          </div>
        </div>
      ) : (
        <div key={i} className={`${dir > 0 ? "slide-in" : "rise"} flex min-h-0 flex-1`}>
          <EvidenceDrawer wide docId={item.document_id} field={item.field ?? "supplier_name"} tenderId={tenderId}
            refreshKey={refreshKey} onClose={onExit} onChanged={onChanged}
            onActed={(a) => { setHandled((h) => ({ ...h, [i]: a })); setTimeout(() => go(i + 1), 450); }}
            top={
              <div className={`border-b border-line px-6 py-5 ${item.severity === "critical" ? "bg-crit-soft" : "bg-warn-soft"}`}>
                <div className="text-xs font-semibold uppercase tracking-wide text-muted">{item.supplier}{item.page ? ` · page ${item.page}` : ""}</div>
                <p className={`mt-1 text-lg font-medium leading-snug ${item.severity === "critical" ? "text-crit" : "text-warn"}`}>{item.message}</p>
                <p className="mt-2 text-sm text-muted">
                  {item.field ? "Check the highlighted page, then approve what the bid says or correct it. Either way it is logged."
                    : "This applies to the whole document. Note it, then move on; it will appear in the brief."}
                </p>
              </div>
            } />
        </div>
      )}
    </div>
  );
}
