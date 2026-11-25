"use client";
import { useEffect, useState } from "react";
import { api, type AuditEntry } from "@/lib/api";
import { ErrorBox, Spinner } from "./ui";

export default function AuditTab({ tenderId, refreshKey }: { tenderId: string; refreshKey: number }) {
  const [rows, setRows] = useState<AuditEntry[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api<AuditEntry[]>(`/api/tenders/${tenderId}/audit`).then(setRows).catch((e) => setErr(e.message)); }, [tenderId, refreshKey]);
  if (err) return <div className="p-6"><ErrorBox error={err} /></div>;
  if (!rows) return <p className="p-6 text-muted"><Spinner /> Loading…</p>;
  return (
    <div className="overflow-auto px-6 py-5">
      <h2 className="mb-1 text-lg font-semibold">Audit log</h2><p className="mb-3 text-sm text-muted">Every upload, correction and approval, newest first.</p>
      <table className="w-full text-xs" data-testid="audit-table">
        <thead className="text-left text-muted"><tr>{["When", "Who", "Action", "Document", "Field", "Old", "New", "Reason"].map((h) => <th key={h} className="border-b border-line px-2 py-1 font-medium">{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="whitespace-nowrap border-b border-line px-2 py-1">{new Date(r.at).toLocaleString()}</td>
              <td className="border-b border-line px-2 py-1">{r.reviewer}</td>
              <td className="border-b border-line px-2 py-1">{r.action}</td>
              <td className="border-b border-line px-2 py-1">{r.filename ?? "—"}</td>
              <td className="border-b border-line px-2 py-1">{r.field ?? "—"}</td>
              <td className="border-b border-line px-2 py-1 tabular">{r.old_value ?? "—"}</td>
              <td className="border-b border-line px-2 py-1 tabular font-medium">{r.new_value ?? "—"}</td>
              <td className="border-b border-line px-2 py-1">{r.reason ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
