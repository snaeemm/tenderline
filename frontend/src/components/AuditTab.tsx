"use client";
import { ArrowRight, Check, FilePlus2, FileText, Pencil, RotateCcw, Sparkles, Trash2, Undo2, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { api, type AuditEntry } from "@/lib/api";
import { ErrorBox, Spinner } from "./ui";

const ACTION: Record<string, { label: string; icon: LucideIcon; tone: string }> = {
  correct: { label: "Corrected", icon: Pencil, tone: "text-[var(--accent)] bg-brand-soft" },
  approve: { label: "Approved", icon: Check, tone: "text-ok bg-ok-soft" },
  bulk_approve: { label: "Bulk approved", icon: Check, tone: "text-ok bg-ok-soft" },
  unapprove: { label: "Unapproved", icon: Undo2, tone: "text-warn bg-warn-soft" },
  revert: { label: "Reverted", icon: RotateCcw, tone: "text-warn bg-warn-soft" },
  upload: { label: "Uploaded", icon: FilePlus2, tone: "text-muted bg-panel" },
  reprocess: { label: "Re-read", icon: Sparkles, tone: "text-muted bg-panel" },
  generate_brief: { label: "Brief drafted", icon: FileText, tone: "text-muted bg-panel" },
  edit_brief: { label: "Brief edited", icon: Pencil, tone: "text-muted bg-panel" },
  delete_document: { label: "Removed", icon: Trash2, tone: "text-crit bg-crit-soft" },
};
const label = (f: string | null) => (f ? f.replaceAll("_", " ").replace(/\baed\b/, "(AED)") : "");

export default function AuditTab({ tenderId, refreshKey }: { tenderId: string; refreshKey: number }) {
  const [rows, setRows] = useState<AuditEntry[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [onlyPeople, setOnlyPeople] = useState(true);
  useEffect(() => { api<AuditEntry[]>(`/api/tenders/${tenderId}/audit`).then(setRows).catch((e) => setErr(e.message)); }, [tenderId, refreshKey]);
  if (err) return <div className="p-6"><ErrorBox error={err} /></div>;
  if (!rows) return <p className="p-6 text-muted"><Spinner /> Loading…</p>;
  const shown = onlyPeople ? rows.filter((r) => r.reviewer !== "system") : rows;

  return (
    <div className="min-h-0 w-full flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-6 py-8">
        <div className="flex items-end gap-4">
          <div className="flex-1">
            <h2 className="text-3xl font-semibold"><span className="text-gradient">Audit trail</span></h2>
            <p className="mt-1 text-sm text-muted">Who changed what, when and why. Newest first.</p>
          </div>
          <div className="flex rounded-lg border border-line p-0.5 text-xs">
            {[["Reviewer actions", true], ["Everything", false]].map(([t, v]) => (
              <button key={String(v)} onClick={() => setOnlyPeople(v as boolean)}
                className={`rounded-md px-3 py-1.5 ${onlyPeople === v ? "bg-panel font-medium text-ink" : "text-muted"}`}>{t as string}</button>
            ))}
          </div>
        </div>

        {shown.length === 0 && <p className="mt-10 text-center text-muted">Nothing yet. Corrections and approvals will appear here.</p>}
        <ol className="relative mt-8 border-l border-line pl-8" data-testid="audit-table">
          {shown.map((r, i) => {
            const a = ACTION[r.action] ?? { label: r.action, icon: FileText, tone: "text-muted bg-panel" };
            return (
              <li key={r.id} className="rise relative pb-6" style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}>
                <span className={`absolute -left-[45px] grid h-7 w-7 place-items-center rounded-full ring-4 ring-[var(--bg)] ${a.tone}`}><a.icon size={14} /></span>
                <div className="card rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-panel text-[10px] font-semibold uppercase">{r.reviewer.slice(0, 2)}</span>
                    <b>{r.reviewer}</b>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${a.tone}`}>{a.label}</span>
                    {r.field && <span className="text-muted">{label(r.field)}</span>}
                    <span className="ml-auto text-xs text-muted">{new Date(r.at).toLocaleString()}</span>
                  </div>
                  {r.filename && <div className="mt-1 text-xs text-muted">{r.filename}</div>}
                  {(r.action === "correct" || r.action === "revert") && (
                    <div className="mono mt-3 flex flex-wrap items-center gap-2 text-sm">
                      <span className="rounded-md bg-crit-soft px-2 py-0.5 text-crit line-through decoration-crit/50">{r.old_value ?? "not stated"}</span>
                      <ArrowRight size={14} className="text-muted" />
                      <span className="rounded-md bg-ok-soft px-2 py-0.5 text-ok">{r.new_value ?? "not stated"}</span>
                    </div>
                  )}
                  {r.action !== "correct" && r.new_value && r.action !== "revert" && <div className="mt-1 text-xs text-muted">{r.new_value}</div>}
                  {r.reason && <p className="mt-2 border-l-2 border-[var(--accent)] pl-3 text-sm italic text-ink/80">“{r.reason}”</p>}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
