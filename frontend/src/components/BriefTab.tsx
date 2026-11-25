"use client";
import { useEffect, useState } from "react";
import { API, api, ApiError, type Brief } from "@/lib/api";
import { useReviewer } from "@/lib/reviewer";
import { Badge, Button, ErrorBox, Spinner } from "./ui";

export default function BriefTab({ tenderId, llmAvailable }: { tenderId: string; llmAvailable: boolean }) {
  const reviewer = useReviewer();
  const [brief, setBrief] = useState<Brief | null>(null);
  const [summary, setSummary] = useState("");
  const [clar, setClar] = useState<Brief["clarifications"]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(true);
  const [warnings, setWarnings] = useState<string[]>([]);

  const apply = (b: Brief) => { setBrief(b); setSummary(b.summary_md ?? ""); setClar(b.clarifications ?? []); setSaved(true); };
  useEffect(() => {
    api<Brief>(`/api/tenders/${tenderId}/brief`).then(apply)
      .catch((e) => { if (!(e instanceof ApiError && e.status === 404)) setErr(e.message); });
  }, [tenderId]);

  async function generate(useLlm: boolean) {
    if (brief && !saved && !confirm("Discard unsaved edits and regenerate?")) return;
    setBusy(useLlm ? "llm" : "template"); setErr(null);
    try {
      const b = await api<Brief>(`/api/tenders/${tenderId}/brief/generate?use_llm=${useLlm}`, { method: "POST" });
      apply(b); setWarnings(b.unsupported_numbers ?? []);
    } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  }
  async function save() {
    if (!reviewer.trim()) { setErr("Enter your name in the Reviewer box first."); return; }
    setBusy("save"); setErr(null);
    try { apply(await api<Brief>(`/api/tenders/${tenderId}/brief`, { method: "PUT", body: JSON.stringify({ reviewer, summary_md: summary, clarifications: clar }) })); }
    catch (e) { setErr((e as Error).message); }
    setBusy(null);
  }

  return (
    <div className="w-full overflow-y-auto"><div className="mx-auto max-w-4xl space-y-4 px-6 py-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold">Review brief</h2>
        {brief && <Badge t={brief.source === "llm" ? "ok" : "warn"}>{brief.source === "llm" ? "Drafted by the local model: read before using" : "Built from a fixed template (no model)"}</Badge>}
        {!saved && <Badge t="warn">unsaved edits</Badge>}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="primary" disabled={!!busy || !llmAvailable} onClick={() => generate(true)} data-testid="generate-brief-llm"
            title={llmAvailable ? "" : "Local model offline; use the template"}>{busy === "llm" && <Spinner />}Draft with local model</Button>
          <Button disabled={!!busy} onClick={() => generate(false)} data-testid="generate-brief">{busy === "template" && <Spinner />}Draft from template</Button>
          <Button disabled={!!busy || !brief || saved} onClick={save} data-testid="save-brief">{busy === "save" && <Spinner />}Save edits</Button>
        </div>
      </div>
      <p className="text-xs text-muted">
        Drafts use <b>only facts you approved</b> in the comparison. Unapproved facts are listed as pending and their values are never sent
        to the model. Nothing is sent to suppliers: copy the drafts into your own correspondence.
      </p>
      {busy === "llm" && <p className="text-xs text-brand"><Spinner /> Drafting with the local model, typically 30 to 90 seconds…</p>}
      {err && <ErrorBox error={err} />}
      {warnings.length > 0 && (
        <div role="alert" className="rounded-md border border-crit/40 bg-crit-soft p-3 text-xs text-crit">
          The draft contains figures that are not among the approved facts: <b>{warnings.join(", ")}</b>. Check and edit before export.
        </div>
      )}
      {brief && (
        <>
          <label className="block">
            <span className="text-sm font-semibold">Summary</span>
            <textarea value={summary} onChange={(e) => { setSummary(e.target.value); setSaved(false); }} rows={16} data-testid="brief-summary"
              className="mt-1 w-full rounded-md border border-line-strong bg-surface p-3 font-mono text-[13px] leading-relaxed" />
          </label>
          <div>
            <span className="text-sm font-semibold">Questions for suppliers (drafts, not sent)</span>
            {clar.length === 0 && <p className="text-xs text-muted">No clarification points on approved facts.</p>}
            {clar.map((c, i) => (
              <label key={c.document_id} className="mt-2 block">
                <span className="text-sm font-medium">{c.supplier}</span>
                <textarea value={c.body} rows={9} className="mt-1 w-full rounded-md border border-line-strong bg-surface p-3 font-mono text-[13px]"
                  onChange={(e) => { const n = [...clar]; n[i] = { ...c, body: e.target.value }; setClar(n); setSaved(false); }} />
              </label>
            ))}
          </div>
          <div className="flex gap-2 border-t border-line pt-3">
            <a className={`rounded-md bg-brand px-3 py-1.5 text-sm font-medium text-white dark:text-bg ${!saved ? "pointer-events-none opacity-50" : ""}`}
              href={`${API}/api/tenders/${tenderId}/export/brief.md`} data-testid="export-brief" download>Export brief (.md)</a>
            <a className="rounded-md border border-line-strong bg-surface px-3 py-1.5 text-sm font-medium" href={`${API}/api/tenders/${tenderId}/export/comparison.csv`} download data-testid="export-csv">Export comparison (.csv)</a>
            {!saved && <span className="self-center text-xs text-warn">Save edits before exporting.</span>}
          </div>
        </>
      )}
      {!brief && !err && <p className="rounded-md border border-dashed border-line-strong p-8 text-center text-muted">No brief yet. Approve values in the Compare tab, then create a draft here.</p>}
    </div></div>
  );
}
