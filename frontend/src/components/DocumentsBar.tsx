"use client";
import { useRef, useState } from "react";
import { api, SOURCE_LABEL, type DocSummary, type Tender } from "@/lib/api";
import { Badge, Button, Spinner } from "./ui";

export default function DocumentsBar({ tender, llmAvailable, onChange }:
  { tender: Tender; llmAvailable: boolean; onChange: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const tenderRef = useRef<HTMLInputElement>(null);
  const bidRef = useRef<HTMLInputElement>(null);
  const hasTender = tender.documents.some((d) => d.role === "tender");

  async function upload(role: "tender" | "bid", files: FileList | null) {
    if (!files?.length) return;
    setErr(null); setUploading(true);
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
    try { await api(`/api/documents/${d.id}/reprocess?mode=${mode}`, { method: "POST" }); }
    catch (e) { setErr((e as Error).message); }
    onChange();
  }
  async function remove(d: DocSummary) {
    if (!confirm(`Remove ${d.filename} from this workspace?`)) return;
    await api(`/api/documents/${d.id}`, { method: "DELETE" }).catch((e) => setErr(e.message));
    onChange();
  }

  return (
    <section aria-label="Documents" className="border-b border-line px-4 py-2.5">
      <div className="flex flex-wrap items-stretch gap-2">
        {tender.documents.map((d) => (
          <div key={d.id} data-testid={`doc-${d.filename}`}
            className="glass rise flex min-w-56 flex-col gap-1 rounded-2xl border border-line px-3.5 py-2.5 text-xs transition hover:border-gold/50">
            <div className="flex items-center gap-2">
              <Badge t={d.role === "tender" ? "info" : "muted"}>{d.role === "tender" ? "Tender brief" : "Bid"}</Badge>
              <span className="truncate font-medium" title={d.filename}>{d.supplier ?? d.filename}</span>
            </div>
            <div className="flex items-center gap-2 text-muted">
              {d.status === "done" && <Badge t={d.source === "llm" ? "ok" : d.source === "none" ? "crit" : "warn"}>
                {SOURCE_LABEL[d.source ?? ""] ?? (d.role === "tender" ? "Requirements loaded" : d.source)}</Badge>}
              {(d.status === "queued" || d.status === "processing") &&
                <span className="flex items-center gap-1 text-brand"><Spinner />{d.status === "queued" ? "Queued" : "Extracting with local model…"}</span>}
              {d.status === "failed" && <Badge t="crit">Failed</Badge>}
              {d.latency_ms ? <span className="tabular">{(d.latency_ms / 1000).toFixed(1)}s</span> : null}
              {d.status === "done" && d.role === "bid" && <span>{d.issue_count} issues</span>}
            </div>
            {d.error && <div className="text-crit" title={d.error}>{d.error.slice(0, 90)}</div>}
            <div className="flex gap-1">
              {d.status === "failed" && <Button className="!px-2 !py-0.5 text-xs" onClick={() => reprocess(d, "auto")}>Retry</Button>}
              {d.status === "done" && d.role === "bid" && (
                <Button className="!px-2 !py-0.5 text-xs" disabled={!llmAvailable}
                  title={llmAvailable ? "Discard the current result and extract again with the local model" : "Local model offline"}
                  onClick={() => confirm("Re-extract with the local model? Reviewer corrections on this bid will be replaced.") && reprocess(d, "llm")}>
                  Re-run with model
                </Button>
              )}
              <Button variant="ghost" className="!px-2 !py-0.5 text-xs" onClick={() => remove(d)}>Remove</Button>
            </div>
          </div>
        ))}
        <div className="flex flex-col justify-center gap-1">
          <input ref={tenderRef} type="file" accept="application/pdf" hidden onChange={(e) => upload("tender", e.target.files)} />
          <input ref={bidRef} type="file" accept="application/pdf" multiple hidden data-testid="upload-bid" onChange={(e) => upload("bid", e.target.files)} />
          {!hasTender && <Button onClick={() => tenderRef.current?.click()} disabled={uploading}>+ Tender brief</Button>}
          <Button onClick={() => bidRef.current?.click()} disabled={uploading}>{uploading && <Spinner />}+ Supplier bids</Button>
        </div>
      </div>
      {err && <p role="alert" className="mt-1 text-xs text-crit">{err}</p>}
    </section>
  );
}
