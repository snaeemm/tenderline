"use client";
import { ArrowUp, BadgeCheck, CircleAlert, Quote, Search, X } from "lucide-react";
import { useState } from "react";
import { API, api } from "@/lib/api";
import { shortName } from "@/lib/issues";
import GlowFrame from "./GlowFrame";
import { ErrorBox, Spinner } from "./ui";

interface Cite { document_id: string; filename: string; page: number | null; excerpt: string; verified: boolean; citation: string }
interface Ans { document_id: string; supplier: string; answer: string; citations: Cite[]; retrieved_pages: number[] }
interface Result { question: string; answers: Ans[]; latency_ms: number; prompt_version: string }

const EXAMPLES = [
  "Which bids cover emergency call-outs, and where does each supplier say so?",
  "How are call-outs priced if they're not included?",
  "Who mentions electric bus capability?",
];

export default function AskTab({ tenderId, llmAvailable, colorOf }: { tenderId: string; llmAvailable: boolean; colorOf?: (docId: string) => string }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<Cite | null>(null);

  async function ask(question = q) {
    if (question.trim().length < 5) return;
    setQ(question); setBusy(true); setErr(null); setRes(null);
    try { setRes(await api<Result>(`/api/tenders/${tenderId}/ask`, { method: "POST", body: JSON.stringify({ question }) })); }
    catch (x) { setErr((x as Error).message); }
    setBusy(false);
  }

  return (
    <div className="flex min-h-0 flex-1">
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="relative overflow-hidden border-b border-line">
          <div className="mesh" aria-hidden><span /><span /><span /></div>
          <div className="relative mx-auto max-w-3xl px-6 py-10 text-center">
            <h2 className="text-3xl font-semibold"><span className="text-gradient">Ask the bids</span></h2>
            <p className="mt-1 text-sm text-muted">Answers per supplier, with quotes checked against the PDF.</p>
            <GlowFrame className="mt-6">
              <form onSubmit={(e) => { e.preventDefault(); ask(); }} className="flex items-center gap-3 bg-surface px-4 py-2">
                <Search size={18} className="shrink-0 text-muted" />
                <input value={q} onChange={(e) => setQ(e.target.value)} data-testid="ask-input" disabled={!llmAvailable}
                  placeholder={llmAvailable ? "Ask anything about the bids…" : "Needs the local model (Ollama)"}
                  className="h-11 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
                <button type="submit" disabled={busy || !llmAvailable || q.trim().length < 5} aria-label="Ask"
                  className="bg-grad grid h-9 w-9 place-items-center rounded-lg disabled:opacity-40">{busy ? <Spinner /> : <ArrowUp size={17} />}</button>
              </form>
            </GlowFrame>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {EXAMPLES.map((x) => (
                <button key={x} onClick={() => ask(x)} disabled={!llmAvailable || busy}
                  className="rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-muted transition hover:-translate-y-px hover:border-[var(--accent)] hover:text-ink disabled:opacity-50">{x}</button>
              ))}
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-5xl px-6 py-6">
          {!llmAvailable && <ErrorBox error="Ask needs the local model and embeddings (Ollama). Overview and Compare work without it." />}
          {err && llmAvailable && <ErrorBox error={err} onRetry={() => ask()} />}
          {busy && (
            <div className="grid gap-4 md:grid-cols-3">
              {[0, 1, 2].map((i) => <div key={i} className="h-40 animate-pulse rounded-xl border border-line bg-surface" />)}
            </div>
          )}
          {res && (
            <div data-testid="ask-results">
              <p className="mb-3 text-sm text-muted"><span className="text-ink">“{res.question}”</span> · {(res.latency_ms / 1000).toFixed(1)}s · AI answer, check the quotes</p>
              <div className="grid gap-4 md:grid-cols-3">
                {res.answers.map((a, i) => {
                  const color = colorOf?.(a.document_id) ?? "var(--accent)";
                  return (
                    <article key={a.document_id} className="card spot rise flex flex-col overflow-hidden rounded-xl border border-line" style={{ animationDelay: `${i * 100}ms` }}>
                      <div className="h-[2px]" style={{ background: `linear-gradient(90deg, ${color}, transparent 85%)` }} />
                      <div className="p-4">
                        <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} /><h3 className="font-semibold">{shortName(a.supplier)}</h3></div>
                        <p className="mt-2 text-[15px] leading-relaxed">{a.answer}</p>
                      </div>
                      <div className="mt-auto space-y-2 border-t border-line p-3">
                        {a.citations.length === 0 && <p className="text-xs text-muted">No supporting quote found.</p>}
                        {a.citations.map((c, k) => (
                          <button key={k} onClick={() => setPreview(c)} className="group w-full rounded-lg bg-panel p-2.5 text-left text-xs transition hover:ring-1 hover:ring-[var(--accent)]">
                            <div className="mb-1 flex items-center gap-1.5">
                              {c.verified ? <BadgeCheck size={13} className="text-ok" /> : <CircleAlert size={13} className="text-crit" />}
                              <span className={c.verified ? "text-ok" : "text-crit"}>{c.verified ? `Verified · p.${c.page}` : c.citation === "embedded_instruction" ? "Hidden instruction, rejected" : "Not found in PDF"}</span>
                            </div>
                            <span className="flex gap-1.5 text-ink/80"><Quote size={12} className="mt-0.5 shrink-0 text-muted" />{c.excerpt}</span>
                          </button>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
      {preview?.page && (
        <aside className="slide-in w-[460px] shrink-0 overflow-y-auto border-l border-line bg-surface p-4">
          <div className="mb-3 flex items-center"><span className="text-sm font-medium">{preview.filename} · p.{preview.page}</span>
            <button onClick={() => setPreview(null)} className="ml-auto grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-panel" aria-label="Close"><X size={16} /></button></div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${API}/api/documents/${preview.document_id}/pages/${preview.page}.png`} alt="" className="w-full rounded-lg border border-line bg-white" />
        </aside>
      )}
    </div>
  );
}
