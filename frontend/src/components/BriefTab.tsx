"use client";
import { Check, Copy, Download, FileSpreadsheet, FileText, Pencil, Eye, Sparkles, LayoutTemplate, Mail, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { API, api, ApiError, type Brief } from "@/lib/api";
import { useReviewer } from "@/lib/reviewer";
import { shortName } from "@/lib/issues";
import GlowFrame from "./GlowFrame";
import { Button, ErrorBox, Spinner } from "./ui";

function parseEmail(body: string) {
  const m = body.match(/^Subject:\s*(.+)\n+/);
  return m ? { subject: m[1].trim(), rest: body.slice(m[0].length) } : { subject: "Clarification request", rest: body };
}

export default function BriefTab({ tenderId, llmAvailable }: { tenderId: string; llmAvailable: boolean }) {
  const reviewer = useReviewer();
  const [brief, setBrief] = useState<Brief | null>(null);
  const [summary, setSummary] = useState("");
  const [clar, setClar] = useState<Brief["clarifications"]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(true);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [editingClar, setEditingClar] = useState<number | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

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
      apply(b); setWarnings(b.unsupported_numbers ?? []); setEditing(false);
    } catch (e) { setErr((e as Error).message); }
    setBusy(null);
  }
  async function save() {
    if (!reviewer.trim()) { setErr("Enter your name in the Reviewer box first."); return; }
    setBusy("save"); setErr(null);
    try { apply(await api<Brief>(`/api/tenders/${tenderId}/brief`, { method: "PUT", body: JSON.stringify({ reviewer, summary_md: summary, clarifications: clar }) })); setEditing(false); setEditingClar(null); }
    catch (e) { setErr((e as Error).message); }
    setBusy(null);
  }
  function copy(i: number) {
    navigator.clipboard?.writeText(clar[i].body).then(() => { setCopied(i); setTimeout(() => setCopied(null), 1500); });
  }

  const checklist = [
    { ok: !!brief, text: "Draft created" },
    { ok: !!brief && saved, text: "Edits saved" },
    { ok: warnings.length === 0, text: "No unsupported figures" },
  ];

  return (
    <div className="min-h-0 w-full flex-1 overflow-y-auto">
      <div className="relative overflow-hidden border-b border-line">
        <div className="mesh" aria-hidden><span /><span /><span /></div>
        <div className="relative mx-auto flex max-w-6xl flex-wrap items-end gap-4 px-6 py-8">
          <div className="min-w-0 flex-1">
            <p className="mono text-[11px] uppercase tracking-[0.2em] text-muted">Step 3 · Brief &amp; export</p>
            <h2 className="mt-1 text-3xl font-semibold"><span className="text-gradient">Review brief</span></h2>
            <p className="mt-1 max-w-xl text-sm text-muted">Built only from values you approved. You edit it; nothing is sent to suppliers.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={!!busy || !llmAvailable} onClick={() => generate(true)} data-testid="generate-brief-llm"
              title={llmAvailable ? "Draft with the local model" : "Local model offline; use the template"}>
              {busy === "llm" ? <Spinner /> : <Sparkles size={15} />} Draft with AI
            </Button>
            <Button disabled={!!busy} onClick={() => generate(false)} data-testid="generate-brief">
              {busy === "template" ? <Spinner /> : <LayoutTemplate size={15} />} Use template
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-6xl gap-6 px-6 py-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          {busy === "llm" && <p className="flex items-center gap-2 text-sm text-[var(--accent)]"><Spinner /> Drafting with the local model, typically 30 to 90 seconds…</p>}
          {err && <ErrorBox error={err} />}
          {warnings.length > 0 && (
            <div role="alert" className="flex gap-3 rounded-lg border border-crit/30 bg-crit-soft p-4 text-sm text-crit">
              <TriangleAlert size={18} className="shrink-0" />
              <div><b>Check these figures.</b> They don&apos;t match any approved value: {warnings.join(" · ")}</div>
            </div>
          )}

          {!brief && !busy && (
            <div className="rounded-xl border border-dashed border-line-strong p-12 text-center">
              <FileText size={32} className="mx-auto text-muted" />
              <h3 className="mt-3 text-lg font-semibold">No brief yet</h3>
              <p className="mt-1 text-sm text-muted">Approve values in Overview or Compare, then draft with AI or the template.</p>
            </div>
          )}

          {brief && (
            <section className="card rise overflow-hidden rounded-xl border border-line">
              <div className="flex items-center gap-3 border-b border-line px-5 py-3">
                <FileText size={16} className="text-[var(--accent)]" />
                <h3 className="font-semibold">Summary</h3>
                <span className="rounded-full bg-panel px-2 py-0.5 text-[11px] text-muted">{brief.source === "llm" ? "AI draft · read before using" : "Template"}</span>
                {!saved && <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[11px] text-warn">Unsaved</span>}
                <button data-testid="edit-summary" onClick={() => setEditing(!editing)} className="ml-auto flex items-center gap-1.5 text-sm text-muted hover:text-ink">
                  {editing ? <><Eye size={14} /> Preview</> : <><Pencil size={14} /> Edit</>}
                </button>
              </div>
              {editing ? (
                <textarea value={summary} onChange={(e) => { setSummary(e.target.value); setSaved(false); }} rows={20} data-testid="brief-summary"
                  className="block w-full resize-y border-0 bg-panel p-5 font-mono text-[13px] leading-relaxed outline-none" />
              ) : (
                <div className="prose-brief px-6 py-4 text-[15px]">
                  <ReactMarkdown>{summary}</ReactMarkdown>
                </div>
              )}
            </section>
          )}

          {brief && (
            <section>
              <div className="mb-3 flex items-baseline gap-2">
                <h3 className="text-lg font-semibold">Questions for suppliers</h3>
                <span className="text-sm text-muted">drafts · copy into your own email</span>
              </div>
              {clar.length === 0 && <p className="text-sm text-muted">No open questions on approved values.</p>}
              <div className="grid gap-4 md:grid-cols-2">
                {clar.map((c, i) => {
                  const { subject, rest } = parseEmail(c.body);
                  return (
                    <article key={c.document_id} className="card spot flex flex-col overflow-hidden rounded-xl border border-line">
                      <div className="space-y-1 border-b border-line px-4 py-3 text-sm">
                        <div className="flex items-center gap-2"><Mail size={14} className="text-[var(--accent)]" /><span className="text-muted">To</span><b>{shortName(c.supplier)}</b>
                          <span className="ml-auto rounded-full bg-panel px-2 text-[10px] uppercase tracking-wider text-muted">Draft</span></div>
                        <div className="truncate"><span className="text-muted">Subject </span>{subject}</div>
                      </div>
                      {editingClar === i ? (
                        <textarea value={c.body} rows={10} autoFocus className="flex-1 resize-y border-0 bg-panel p-4 font-mono text-xs outline-none"
                          onChange={(e) => { const n = [...clar]; n[i] = { ...c, body: e.target.value }; setClar(n); setSaved(false); }} />
                      ) : (
                        <pre className="max-h-56 flex-1 overflow-auto whitespace-pre-wrap px-4 py-3 font-sans text-[13px] leading-relaxed text-ink/90">{rest}</pre>
                      )}
                      <div className="flex gap-3 border-t border-line px-4 py-2 text-xs">
                        <button onClick={() => copy(i)} className="flex items-center gap-1 text-muted hover:text-ink">
                          {copied === i ? <><Check size={13} className="text-ok" /> Copied</> : <><Copy size={13} /> Copy</>}
                        </button>
                        <button onClick={() => setEditingClar(editingClar === i ? null : i)} className="flex items-center gap-1 text-muted hover:text-ink">
                          <Pencil size={13} /> {editingClar === i ? "Done" : "Edit"}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <aside className="lg:sticky lg:top-4 lg:self-start">
          <GlowFrame>
            <div className="space-y-4 bg-surface p-5">
              <h3 className="font-semibold">Export</h3>
              <ul className="space-y-2 text-sm">
                {checklist.map((c) => (
                  <li key={c.text} className="flex items-center gap-2">
                    <span className={`grid h-5 w-5 place-items-center rounded-full ${c.ok ? "bg-ok-soft text-ok" : "bg-panel text-muted"}`}>{c.ok ? <Check size={12} strokeWidth={3} /> : "·"}</span>
                    <span className={c.ok ? "" : "text-muted"}>{c.text}</span>
                  </li>
                ))}
              </ul>
              <Button variant="primary" className="w-full" disabled={!brief || saved || !!busy} onClick={save} data-testid="save-brief">
                {busy === "save" ? <Spinner /> : <Check size={15} />} {saved ? "All changes saved" : "Save changes"}
              </Button>
              <div className="space-y-2 border-t border-line pt-4">
                <a href={`${API}/api/tenders/${tenderId}/export/brief.md`} download data-testid="export-brief"
                  className={`flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-sm transition hover:border-[var(--accent)] ${!brief || !saved ? "pointer-events-none opacity-40" : ""}`}>
                  <FileText size={18} className="text-[var(--accent)]" /><div className="flex-1"><div className="font-medium">Brief</div><div className="text-xs text-muted">Markdown, with evidence &amp; audit</div></div><Download size={15} className="text-muted" />
                </a>
                <a href={`${API}/api/tenders/${tenderId}/export/comparison.csv`} download data-testid="export-csv"
                  className="flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 text-sm transition hover:border-[var(--accent)]">
                  <FileSpreadsheet size={18} className="text-[var(--accent)]" /><div className="flex-1"><div className="font-medium">Comparison</div><div className="text-xs text-muted">CSV for Excel</div></div><Download size={15} className="text-muted" />
                </a>
              </div>
              <p className="text-xs text-muted">Award decisions and supplier communications stay with you.</p>
            </div>
          </GlowFrame>
        </aside>
      </div>
    </div>
  );
}
