"use client";
import { useRef, useState } from "react";
import { api, type DocSummary, type Tender } from "@/lib/api";
import { Button, Dot, Spinner } from "./ui";

function statusOf(d: DocSummary): { t: "crit" | "warn" | "ok" | "info"; text: string } {
  if (d.status === "queued") return { t: "info", text: "Waiting" };
  if (d.status === "processing") return { t: "info", text: "Reading…" };
  if (d.status === "failed") return { t: "crit", text: "Failed" };
  if (d.source === "none") return { t: "warn", text: "Enter values manually" };
  return { t: "ok", text: "Ready" };
}

export default function DocumentsBar({ tender, llmAvailable, onChange }:
  { tender: Tender; llmAvailable: boolean; onChange: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const busy = tender.documents.some((d) => d.status !== "done");
  const [open, setOpen] = useState(busy || tender.documents.length === 0);
  const tenderRef = useRef<HTMLInputElement>(null);
  const bidRef = useRef<HTMLInputElement>(null);
  const hasTender = tender.documents.some((d) => d.role === "tender");

  async function upload(role: "tender" | "bid", files: FileList | null) {
    if (!files?.length) return;
    setErr(null); setUploading(true); setOpen(true);
    try {
      for (const f of Array.from(files)) {
        const fd = new FormData(); fd.append("role", role); fd.append("file", f);
        await api(`/api/tenders/${tender.id}/documents`, { method: "POST", body: fd });
      }
    } catch (e) { setErr((e as Error).message); }
    setUploading(false); onChange();
  }
  async function reprocess(d: DocSummary, mode: string) {
    setErr(null);
    try { await api(`/api/documents/${d.id}/reprocess?mode=${mode}`, { method: "POST" }); } catch (e) { setErr((e as Error).message); }
    onChange();
  }
  async function remove(d: DocSummary) {
    if (!confirm(`Remove ${d.filename} from this workspace?`)) return;
    await api(`/api/documents/${d.id}`, { method: "DELETE" }).catch((e) => setErr(e.message));
    onChange();
  }

  return (
    <section aria-label="Documents" className="border-b border-line bg-surface px-4 py-2">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        <button onClick={() => setOpen(!open)} className="font-medium hover:underline" aria-expanded={open}>
          {open ? "▾" : "▸"} Documents ({tender.documents.length})
        </button>
        {!open && tender.documents.map((d) => {
          const s = statusOf(d);
          return <span key={d.id} className="flex items-center gap-1.5 text-muted"><Dot t={s.t} title={s.text} />{d.role === "tender" ? "Tender brief" : d.supplier ?? d.filename}</span>;
        })}
        <div className="ml-auto flex gap-2">
          <input ref={tenderRef} type="file" accept="application/pdf" hidden onChange={(e) => upload("tender", e.target.files)} />
          <input ref={bidRef} type="file" accept="application/pdf" multiple hidden data-testid="upload-bid" onChange={(e) => upload("bid", e.target.files)} />
          {!hasTender && <Button onClick={() => tenderRef.current?.click()} disabled={uploading}>Upload tender brief</Button>}
          <Button onClick={() => bidRef.current?.click()} disabled={uploading}>{uploading && <Spinner />}Upload bids</Button>
        </div>
      </div>
      {open && (
        <table className="mt-2 w-full text-sm">
          <tbody>
            {tender.documents.map((d) => {
              const s = statusOf(d);
              return (
                <tr key={d.id} data-testid={`doc-${d.filename}`} className="border-t border-line">
                  <td className="py-1.5 pr-4 text-muted">{d.role === "tender" ? "Tender brief" : "Bid"}</td>
                  <td className="py-1.5 pr-4 font-medium">{d.role === "tender" ? d.filename : d.supplier ?? d.filename}</td>
                  <td className="py-1.5 pr-4"><span className="flex items-center gap-1.5">
                    {d.status === "processing" ? <Spinner /> : <Dot t={s.t} title={s.text} />}{s.text}
                    {d.error && <span className="text-crit">: {d.error.slice(0, 80)}</span>}</span></td>
                  <td className="py-1.5 text-right">
                    {d.status === "failed" && <button className="mr-3 text-brand hover:underline" onClick={() => reprocess(d, "auto")}>Retry</button>}
                    {d.status === "done" && d.role === "bid" && llmAvailable && (
                      <button className="mr-3 text-brand hover:underline"
                        onClick={() => confirm("Read this bid again with the local model? Your corrections on it will be replaced.") && reprocess(d, "llm")}>
                        Re-read with model
                      </button>
                    )}
                    <button className="text-muted hover:text-crit" onClick={() => remove(d)}>Remove</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {err && <p role="alert" className="mt-1 text-xs text-crit">{err}</p>}
    </section>
  );
}
