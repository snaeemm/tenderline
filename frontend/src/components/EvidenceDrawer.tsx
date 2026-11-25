"use client";
import { useEffect, useRef, useState } from "react";
import { API, api, aed, formatValue, MONEY_FIELDS, type AuditEntry, type DocDetail } from "@/lib/api";
import { useReviewer } from "@/lib/reviewer";
import { Button, ErrorBox, Spinner, STATUS_TEXT } from "./ui";

type Box = { x: number; y: number; w: number; h: number };
function flagText(flags: string[]): string {
  if (flags.includes("evidence_is_embedded_instruction")) return "The only support for this value is an instruction hidden in the bid, so it was ignored.";
  if (flags.includes("excerpt_not_a_subtotal_row")) return "The quoted line is not the subtotal row, so the number could not be confirmed. Check the page below.";
  if (flags.includes("citation_not_verified")) return "The quoted text could not be found in the PDF, so the value was not accepted.";
  if (flags.includes("multiple_response_times")) return "The bid gives more than one value here.";
  return "";
}

const CITATION_TEXT: Record<string, string> = {
  verified: "Found word-for-word on this page",
  wrong_page: "Found word-for-word (page number corrected)",
  approximate: "Close match on this page",
  not_found: "Not found in the PDF",
  none: "No supporting excerpt",
};

export default function EvidenceDrawer({ docId, field, tenderId, onClose, onChanged, refreshKey, wide = false, onActed, top, color = "var(--accent)" }: {
  docId: string; field: string; tenderId: string; onClose: () => void; onChanged: () => void; refreshKey: number;
  /** Two-column layout used by the guided review flow. */
  wide?: boolean;
  /** Called after a successful approve / correct (the review flow uses it to advance). */
  onActed?: (action: string) => void;
  /** Extra content rendered above the value (e.g. the issue being reviewed). */
  top?: React.ReactNode;
  /** Supplier line colour for the header band. */
  color?: string;
}) {
  const reviewer = useReviewer();
  const [doc, setDoc] = useState<DocDetail | null>(null);
  const [page, setPage] = useState(1);
  const [hl, setHl] = useState<{ key: string; boxes: Box[] }>({ key: "", boxes: [] });
  const [hist, setHist] = useState<AuditEntry[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState("");
  const panel = useRef<HTMLElement>(null);

  const f = doc?.extraction?.fields[field];

  useEffect(() => {
    let live = true;
    api<DocDetail>(`/api/documents/${docId}`).then((d) => {
      if (!live) return;
      setDoc(d); setErr(null);
      const fl = d.extraction?.fields[field];
      setPage(fl?.evidence.page ?? 1);
      setEditing(false); setReason("");
      setValue(fl?.effective == null ? "" : String(fl.effective));
    }).catch((e) => live && setErr(e.message));
    api<AuditEntry[]>(`/api/tenders/${tenderId}/audit`).then((a) => live && setHist(a.filter((x) => x.document_id === docId && x.field === field)));
    return () => { live = false; };
  }, [docId, field, tenderId, refreshKey]);

  const hlKey = f?.evidence.excerpt && f.evidence.page === page && f.evidence.citation !== "not_found"
    ? `${docId}|${page}|${f.evidence.excerpt}` : "";
  useEffect(() => {
    if (!hlKey || !f?.evidence.excerpt) return;
    const q = new URLSearchParams({ page: String(page), excerpt: f.evidence.excerpt });
    api<{ boxes: Box[] }>(`/api/documents/${docId}/highlight?${q}`).then((h) => setHl({ key: hlKey, boxes: h.boxes })).catch(() => {});
  }, [hlKey, docId, page, f?.evidence.excerpt]);
  const boxes = hl.key === hlKey ? hl.boxes : [];
  const imgSrc = `${API}/api/documents/${docId}/pages/${page}.png`;
  const imgLoaded = loadedSrc === imgSrc;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest("input,textarea");
      if (e.key === "Escape") { e.preventDefault(); if (editing) setEditing(false); else onClose(); }
      if (typing) return;
      if (e.key === "a" && f && !f.approved) { e.preventDefault(); act("approve"); }
      if (e.key === "e") { e.preventDefault(); setEditing(true); }
      if (e.key === "[" ) setPage((p) => Math.max(1, p - 1));
      if (e.key === "]" && doc?.extraction) setPage((p) => Math.min(doc.extraction!.page_count, p + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function act(action: "approve" | "unapprove" | "correct" | "revert", extra: object = {}) {
    if (!reviewer.trim()) { setErr("Enter your name in the Reviewer box (top right) first. Every change is audit-logged."); return; }
    setBusy(true); setErr(null);
    try {
      await api(`/api/documents/${docId}/fields/${field}`, { method: "PATCH", body: JSON.stringify({ action, reviewer, ...extra }) });
      onChanged();
      if (action === "approve" || action === "correct") onActed?.(action);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  const ext = doc?.extraction;
  const isMoney = MONEY_FIELDS.has(field);
  const amountKey = { base_price_aed: "base", vat_amount_aed: "vat", total_price_aed: "total" }[field];
  const amount = amountKey ? ext?.amounts[amountKey] : undefined;
  // The flag sentence already explains a rejected value; don't repeat it as issue boxes.
  const issues = ext?.issues.filter((i) => i.field === field && !(f?.flags.length && ["UNVERIFIED_VALUE", "AMOUNT_MISSING"].includes(i.code))) ?? [];
  const rejected = f?.status === "unverified" && !f.corrected;

  const history = (
            <section className="border-t border-line px-4 py-3">
            <h3 className="mono mb-2 text-[11px] font-bold uppercase tracking-[0.2em] text-muted">History</h3>
            {hist.length === 0 ? <p className="text-xs text-muted">No reviewer actions yet.</p> : (
              <ul className="space-y-1 text-xs" data-testid="field-history">
                {hist.map((h) => (
                  <li key={h.id}><span className="text-muted">{new Date(h.at).toLocaleString()}</span> · <b>{h.reviewer}</b> {h.action}
                    {h.action === "correct" || h.action === "revert" ? <> {h.old_value ?? "—"} → <b>{h.new_value ?? "—"}</b></> : null}
                    {h.reason && <div className="text-muted">“{h.reason}”</div>}</li>
                ))}
              </ul>
            )}
          </section>
  );

  return (
    <aside ref={panel} aria-label="Evidence" data-testid="evidence-drawer"
      className={wide ? "flex min-h-0 min-w-0 flex-1 flex-col" : "slide-in flex w-[480px] shrink-0 flex-col border-l border-line-strong bg-surface shadow-[-20px_0_50px_-20px_rgba(0,0,0,.7)]"}>
      <div className={wide ? "hidden" : "flex items-center gap-3 border-b border-line border-t-2 px-4 py-3"} style={{ borderTopColor: color }}>
        <div className="min-w-0 flex-1">
          <div className="mono truncate text-[10px] uppercase tracking-[0.18em] text-muted">{ext?.fields.supplier_name.effective as string ?? doc?.filename}</div>
          <h2 className="display truncate text-lg font-semibold ">{f?.label ?? field}</h2>
        </div>
        <button onClick={onClose} aria-label="Close evidence drawer" className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-panel hover:text-ink">✕</button>
      </div>
      {err && <div className="p-3"><ErrorBox error={err} /></div>}
      {!doc && !err && <div className="p-4 text-muted"><Spinner /> Loading evidence…</div>}
      {f && ext && (
        <div className={wide ? "grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(360px,1fr)_1.3fr]" : "min-h-0 flex-1 overflow-y-auto"}>
          <div className={wide ? "min-h-0 overflow-y-auto border-r border-line" : ""}>
          {top}
          <section className={wide ? "space-y-3 px-6 py-5" : "space-y-2 border-b border-line px-4 py-3"}>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`display ${wide ? "text-4xl" : "text-3xl"} font-semibold tabular`} data-testid="drawer-value">
                {f.effective != null ? formatValue(field, String(f.effective))
                  : rejected && f.raw_value ? <>{f.raw_value} <span className="text-sm font-normal text-crit">not confirmed</span></>
                  : <span className="text-muted">Not stated</span>}
              </span>
            </div>
            <p className="text-sm text-muted">
              {f.corrected ? `Corrected by ${f.reviewed_by}. The bid itself says: ${f.raw_value ?? "nothing"}.`
                : rejected || (wide && f.effective == null) ? "" : `${STATUS_TEXT[f.status] ?? f.status}.`}
              {f.approved ? " Approved for the brief." : ""}
            </p>
            {!f.corrected && f.flags.length > 0 && <p className="text-sm text-crit">{flagText(f.flags)}</p>}
            {f.note && <p className="text-sm text-muted">Note: {f.note}</p>}
            {!wide && issues.map((i) => <p key={i.code} className={`rounded-lg px-3 py-2 text-sm ${i.severity === "critical" ? "bg-crit-soft text-crit" : "bg-warn-soft text-warn"}`}>{i.message}</p>)}
            {amount && (amount.declared || amount.calculated || amount.reviewer_corrected) && (
              <table className="mono w-full overflow-hidden rounded-lg border border-line bg-panel text-xs [&_td]:px-3 [&_td]:py-1.5">
                <tbody>
                  <tr><td className="uppercase tracking-wider text-muted">Stated in bid</td><td className="text-right">{aed(amount.declared)}</td></tr>
                  <tr><td className="uppercase tracking-wider text-muted">Our calculation</td><td className="text-right font-bold text-[var(--flap-text)]">{aed(amount.calculated)}</td></tr>
                  <tr><td className="uppercase tracking-wider text-muted">Your correction</td><td className="text-right">{aed(amount.reviewer_corrected)}</td></tr>
                </tbody>
              </table>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {rejected ? null : !f.approved
                ? <Button variant="primary" disabled={busy} onClick={() => act("approve")} data-testid="approve-field"
                    title="Approve this value for use in the brief (shortcut: a)">{f.effective == null ? "Confirm: not in the bid" : wide ? "Confirm value" : "Approve"}</Button>
                : <Button disabled={busy} onClick={() => act("unapprove")}>Unapprove</Button>}
              <Button disabled={busy} onClick={() => setEditing((x) => !x)} data-testid="correct-field" title="Shortcut: e">Correct value</Button>
              {f.corrected && <Button disabled={busy} onClick={() => { const r = prompt("Reason for reverting to the extracted value?"); if (r) act("revert", { reason: r }); }}>Revert</Button>}
            </div>
            {editing && (
              <form className="space-y-2 rounded-lg border border-line bg-panel p-3"
                onSubmit={(e) => { e.preventDefault(); act("correct", { value: value.trim() || null, reason }); }}>
                <label className="block text-xs font-medium">
                  Corrected value {isMoney && "(AED)"} <span className="font-normal text-muted">(leave empty to confirm “not stated”)</span>
                  <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} data-testid="correct-value"
                    className="mt-1 w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5 tabular"
                    placeholder={["preventive_maintenance", "emergency_callouts", "spare_parts"].includes(field) ? "included / excluded" : ""} />
                </label>
                <label className="block text-xs font-medium">
                  Reason (required, recorded in the audit log)
                  <textarea required value={reason} onChange={(e) => setReason(e.target.value)} rows={2} data-testid="correct-reason"
                    className="mt-1 w-full rounded-lg border border-line-strong bg-surface px-3 py-1.5" placeholder="e.g. Subtotal row on p.3 reads 1,850,000.00" />
                </label>
                <div className="flex gap-2">
                  <Button variant="primary" type="submit" disabled={busy || !reason.trim()} data-testid="save-correction">{busy && <Spinner />}Save correction</Button>
                  <Button type="button" onClick={() => setEditing(false)}>Cancel</Button>
                </div>
              </form>
            )}
          </section>
          {wide && history}
          </div>

          <section className={wide ? "min-h-0 overflow-y-auto bg-panel px-6 py-5" : "px-4 py-3"}>
            <div className="mb-2 flex items-center gap-2">
              <h3 className="mono text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">Source</h3>
              <span className="truncate text-xs text-muted">{doc.filename}</span>
              <div className="ml-auto flex items-center gap-1 text-xs">
                <Button className="!px-2 !py-0.5" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</Button>
                <span className="tabular" data-testid="drawer-page">Page {page} / {ext.page_count}</span>
                <Button className="!px-2 !py-0.5" disabled={page >= ext.page_count} onClick={() => setPage(page + 1)} aria-label="Next page">›</Button>
                <a className="ml-1 text-brand hover:underline" href={`${API}/api/documents/${docId}/file#page=${page}`} target="_blank" rel="noreferrer">PDF</a>
              </div>
            </div>
            {f.evidence.excerpt && (
              <blockquote className={`mb-2 border-l-4 px-3 py-2 text-xs ${f.evidence.citation === "not_found" ? "border-crit bg-crit-soft" : "border-line-strong bg-panel"}`}>
                <div className="mb-1 text-[11px] text-muted">
                  Cited excerpt, p.{f.evidence.page} · {CITATION_TEXT[f.evidence.citation]}
                  {f.evidence.match_score != null && f.evidence.citation === "approximate" && ` (${f.evidence.match_score}%)`}
                </div>
                “{f.evidence.excerpt}”
              </blockquote>
            )}
            {!f.evidence.excerpt && <p className="mb-2 text-xs text-muted">No excerpt: the value was not found in the document. Browse the pages to confirm.</p>}
            <div className="relative overflow-hidden rounded-lg border border-line bg-white shadow-[0_20px_50px_-20px_rgba(0,0,0,.8)] ring-8 ring-[#09090b]">
              {!imgLoaded && <div className="absolute inset-0 flex items-center justify-center text-muted"><Spinner /></div>}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imgSrc} alt={`Page ${page} of ${doc.filename}`}
                className="block w-full" onLoad={() => setLoadedSrc(imgSrc)} />
              {imgLoaded && boxes.map((b, i) => (
                <span key={i} data-testid="highlight-box" className="pulse-once pointer-events-none absolute rounded-lg bg-[rgba(255,176,0,.35)] shadow-[0_0_12px_rgba(255,176,0,.8)] ring-1 ring-[#ffb000]"
                  style={{ left: `${b.x * 100 - 0.3}%`, top: `${b.y * 100 - 0.2}%`, width: `${b.w * 100 + 0.6}%`, height: `${b.h * 100 + 0.4}%` }} />
              ))}
            </div>
            
          </section>

          {!wide && history}
        </div>
      )}
    </aside>
  );
}
