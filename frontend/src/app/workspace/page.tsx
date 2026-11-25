"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { api, type Health, type Matrix, type QueueItem, type Tender } from "@/lib/api";
import { useReviewer } from "@/lib/reviewer";
import AuditTab from "@/components/AuditTab";
import BriefTab from "@/components/BriefTab";
import ComparisonGrid, { type Pos } from "@/components/ComparisonGrid";
import DocumentsBar from "@/components/DocumentsBar";
import EvidenceDrawer from "@/components/EvidenceDrawer";
import ReviewQueue from "@/components/ReviewQueue";
import AskTab from "@/components/AskTab";
import Overview from "@/components/Overview";
import ReviewFlow from "@/components/ReviewFlow";
import { avatarColor } from "@/lib/issues";
import { ErrorBox, Spinner } from "@/components/ui";

const DERIVED_TO_FIELD: Record<string, string> = { calc_vat: "vat_amount_aed", calc_total: "total_price_aed" };
type Tab = "review" | "overview" | "compare" | "brief" | "ask" | "audit";

function Workspace() {
  const id = useSearchParams().get("id");
  const reviewer = useReviewer();
  const [tender, setTender] = useState<Tender | null>(null);
  const [matrix, setMatrix] = useState<Matrix | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [health, setHealth] = useState<Health | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pos, setPos] = useState<Pos | null>(null);
  const [drawer, setDrawer] = useState<{ docId: string; field: string } | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [rev, setRev] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [flowStart, setFlowStart] = useState(0);
  const [focusDoc, setFocusDoc] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!id) return Promise.resolve();
    return Promise.all([
      api<Tender>(`/api/tenders/${id}`), api<Matrix>(`/api/tenders/${id}/comparison`), api<QueueItem[]>(`/api/tenders/${id}/review-queue`),
    ]).then(([t, m, q]) => { setTender(t); setMatrix(m); setQueue(q); setErr(null); })
      .catch((e: Error) => setErr(e.message));
  }, [id]);

  useEffect(() => {
    const t = setTimeout(() => { load(); api<Health>("/api/health").then(setHealth).catch(() => {}); }, 0);
    return () => clearTimeout(t);
  }, [load]);
  const processing = tender?.documents.some((d) => d.status === "queued" || d.status === "processing");
  useEffect(() => {
    if (!processing) return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [processing, load]);

  const changed = () => { setRev((r) => r + 1); load(); };

  const open = useCallback((p: Pos) => {
    if (!matrix) return;
    const row = matrix.rows[p.r], cell = row?.cells[p.c];
    if (cell) setDrawer({ docId: cell.document_id, field: DERIVED_TO_FIELD[row.field] ?? row.field });
  }, [matrix]);

  const selectQueue = useCallback((i: QueueItem) => {
    if (!matrix) return;
    const field = i.field ?? "supplier_name";
    const r = matrix.rows.findIndex((x) => x.field === field);
    const c = matrix.columns.findIndex((x) => x.document_id === i.document_id);
    if (r >= 0 && c >= 0) { setPos({ r, c }); setDrawer({ docId: i.document_id, field }); setTab("compare"); }
  }, [matrix]);

  const activeQueue = useMemo(() => queue.filter((q) => !q.resolved && q.severity !== "info"), [queue]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,[role=grid]") || tab !== "compare") return;
      if (e.key !== "j" && e.key !== "k") return;
      const list = activeQueue.length ? activeQueue : queue;
      if (!list.length) return;
      const cur = list.findIndex((q) => drawer && q.document_id === drawer.docId && (q.field ?? "supplier_name") === drawer.field);
      const next = e.key === "j" ? (cur + 1) % list.length : (cur - 1 + list.length) % list.length;
      selectQueue(list[next]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeQueue, queue, drawer, selectQueue, tab]);

  async function approveAll() {
    if (!reviewer.trim()) { setToast("Enter your name in the Reviewer box (top right) first."); return; }
    let n = 0;
    for (const c of matrix?.columns ?? []) {
      const r = await api<{ approved: number }>(`/api/documents/${c.document_id}/approve-verified`, { method: "POST", body: JSON.stringify({ reviewer }) }).catch(() => ({ approved: 0 }));
      n += r.approved;
    }
    setToast(`Approved ${n} verified values. Flagged values still need your decision.`);
    changed();
  }

  async function approveVerified(docId: string) {
    if (!reviewer.trim()) { setToast("Enter your name in the Reviewer box (top right) first."); return; }
    try {
      const r = await api<{ approved: number }>(`/api/documents/${docId}/approve-verified`, { method: "POST", body: JSON.stringify({ reviewer }) });
      setToast(`Approved ${r.approved} verified values. Values marked with a dot still need your decision.`);
      changed();
    } catch (e) { setToast((e as Error).message); }
  }
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); }, [toast]);

  if (!id) return <div className="p-6"><ErrorBox error="No workspace selected." /> <Link href="/" className="text-brand underline">Back</Link></div>;
  if (err && !tender) return <div className="p-6"><ErrorBox error={err} onRetry={load} /></div>;
  if (!tender || !matrix) return <p className="p-6 text-muted"><Spinner /> Loading workspace…</p>;

  const tabs: [Tab, string][] = [["overview", "Overview"], ["compare", "Compare in detail"], ["brief", "Brief & export"], ["ask", "Ask the bids"], ["audit", "Audit log"]];
  const precomputed = tender.documents.some((d) => d.role === "bid" && d.source === "precomputed");
  return (
    <div className="flex min-h-0 flex-1 flex-col" style={{ height: "calc(100vh - 86px)" }}>
      <div className="border-b border-line bg-surface px-4 pt-3">
        <div className="flex items-baseline gap-3">
          <Link href="/" className="text-sm text-muted hover:text-ink">Workspaces /</Link>
          <h1 className="truncate text-2xl font-semibold " data-testid="tender-name">{tender.name}</h1>
          {precomputed && <span className="shrink-0 rounded-full bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn"
            title="Demo values were extracted earlier and saved, so the demo works offline. Use “Re-read with model” to run the local model again.">Saved demo data</span>}
        </div>

        <nav className="mt-2 flex gap-5" role="tablist">
          {tabs.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} data-testid={`tab-${k}`}
              className={`-mb-px border-b-2 pb-2 text-sm transition-colors duration-200 ${tab === k || (tab === "review" && k === "overview") ? "tab-active border-transparent font-semibold text-ink" : "border-transparent text-muted hover:text-ink"}`}>{label}</button>
          ))}
        </nav>
      </div>
      {tab !== "review" && <DocumentsBar tender={tender} llmAvailable={!!health?.llm_available} onChange={load} />}
      {err && <div className="px-4 pt-2"><ErrorBox error={err} onRetry={load} /></div>}
      {toast && <div role="status" className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-ink px-4 py-2 text-sm text-bg shadow-lg">{toast}</div>}
      <div className="flex min-h-0 flex-1">
        {tab === "review" && (
          <ReviewFlow tenderId={tender.id} items={activeQueue} startAt={flowStart} refreshKey={rev}
            onExit={() => setTab("overview")} onChanged={changed} />
        )}
        {tab === "overview" && (
          <Overview matrix={matrix} queue={queue} onApproveAll={approveAll} onBrief={() => setTab("brief")}
            onReview={(q) => { setFlowStart(Math.max(0, activeQueue.findIndex((x) => x === q))); setTab("review"); }}
            onCompare={(docId) => { setTab("compare"); setFocusDoc(docId); const c = matrix.columns.findIndex((x) => x.document_id === docId); if (c >= 0) setPos({ r: 0, c }); }} />
        )}
        {tab === "compare" && (
          <>
            <ReviewQueue items={queue} colorOf={(d) => avatarColor(Math.max(0, matrix.columns.findIndex((x) => x.document_id === d)))} onSelect={selectQueue} activeKey={drawer ? `${drawer.docId}:${drawer.field}` : null} />
            <ComparisonGrid focusDoc={focusDoc} matrix={matrix} pos={pos} setPos={setPos} onOpen={open} onApproveVerified={approveVerified} />
            {drawer && <EvidenceDrawer key={`${drawer.docId}`} color={avatarColor(Math.max(0, matrix.columns.findIndex((x) => x.document_id === drawer.docId)))} docId={drawer.docId} field={drawer.field} tenderId={tender.id}
              refreshKey={rev} onClose={() => setDrawer(null)} onChanged={changed} />}
          </>
        )}
        {tab === "brief" && <BriefTab tenderId={tender.id} llmAvailable={!!health?.llm_available} />}
        {tab === "ask" && <AskTab tenderId={tender.id} llmAvailable={!!health?.llm_available} colorOf={(d) => avatarColor(Math.max(0, matrix.columns.findIndex((x) => x.document_id === d)))} />}
        {tab === "audit" && <AuditTab tenderId={tender.id} refreshKey={rev} />}
      </div>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<p className="p-6 text-muted">Loading…</p>}><Workspace /></Suspense>;
}
