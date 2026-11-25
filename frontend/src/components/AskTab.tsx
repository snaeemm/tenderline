"use client";
import { useState } from "react";
import { API, api } from "@/lib/api";
import { Badge, Button, ErrorBox, Spinner } from "./ui";

interface Cite { document_id: string; filename: string; page: number | null; excerpt: string; verified: boolean; citation: string }
interface Ans { document_id: string; supplier: string; answer: string; citations: Cite[]; retrieved_pages: number[] }
interface Result { question: string; answers: Ans[]; latency_ms: number; prompt_version: string }

const EXAMPLES = [
  "Which bids cover emergency call-outs, and where does each supplier say so?",
  "What does each supplier say about high-voltage or electric bus capability?",
  "How are call-outs priced if they are not included?",
];

export default function AskTab({ tenderId, llmAvailable }: { tenderId: string; llmAvailable: boolean }) {
  const [q, setQ] = useState(EXAMPLES[0]);
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<Cite | null>(null);

  async function ask(e?: React.FormEvent) {
    e?.preventDefault(); setBusy(true); setErr(null);
    try { setRes(await api<Result>(`/api/tenders/${tenderId}/ask`, { method: "POST", body: JSON.stringify({ question: q }) })); }
    catch (x) { setErr((x as Error).message); }
    setBusy(false);
  }

  return (
    <div className="flex min-h-0 flex-1">
      <div className="min-w-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
        <div>
          <h2 className="text-lg font-semibold">Ask the bids</h2>
          <p className="text-xs text-muted">Searches each bid separately and answers per supplier with page citations. Quotes are checked
            against the PDF text; unverified quotes are marked. Use this for questions outside the matrix. The matrix stays the record.</p>
        </div>
        {!llmAvailable && <ErrorBox error="Needs the local model and embeddings (Ollama). The comparison matrix and evidence drawer work without it." />}
        <form onSubmit={ask} className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} minLength={5} data-testid="ask-input"
            className="glass flex-1 rounded-full border border-line px-4 py-2 focus:border-brand/60" placeholder="Ask a question about the bids" />
          <Button variant="primary" type="submit" disabled={busy || !llmAvailable || q.length < 5}>{busy && <Spinner />}Ask</Button>
        </form>
        <div className="flex flex-wrap gap-1">
          {EXAMPLES.map((x) => <button key={x} onClick={() => setQ(x)} className="glass rounded-full border border-line px-3 py-1 text-xs text-muted transition hover:-translate-y-px hover:border-gold/60">{x}</button>)}
        </div>
        {busy && <p className="text-xs text-brand"><Spinner /> Retrieving passages and asking the local model, typically 10 to 30 seconds…</p>}
        {err && llmAvailable && <ErrorBox error={err} onRetry={() => ask()} />}
        {res && (
          <div className="space-y-3" data-testid="ask-results">
            <p className="text-xs text-muted">{(res.latency_ms / 1000).toFixed(1)}s · {res.prompt_version} · model output: verify before relying on it</p>
            {res.answers.map((a) => (
              <section key={a.document_id} className="glass rise rounded-2xl border border-line p-4">
                <h3 className="font-semibold">{a.supplier}</h3>
                <p className="mt-1 text-sm">{a.answer}</p>
                <ul className="mt-2 space-y-1">
                  {a.citations.map((c, i) => (
                    <li key={i}>
                      <button onClick={() => setPreview(c)} className="w-full rounded-xl border border-line bg-panel px-3 py-1.5 text-left text-xs transition hover:border-gold/60">
                        {c.verified ? <Badge t="ok">p.{c.page} verified</Badge>
                          : <Badge t="crit">{c.citation === "embedded_instruction" ? "from embedded instruction: rejected" : "quote not found in PDF"}</Badge>}
                        <span className="ml-2">“{c.excerpt}”</span>
                      </button>
                    </li>
                  ))}
                  {a.citations.length === 0 && <li className="text-xs text-muted">No supporting quote (searched pages {a.retrieved_pages.join(", ")}).</li>}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
      {preview?.page && (
        <aside className="glass w-[480px] shrink-0 overflow-y-auto border-l border-line p-3">
          <div className="mb-2 flex items-center"><span className="text-sm font-medium">{preview.filename} · p.{preview.page}</span>
            <Button variant="ghost" className="ml-auto" onClick={() => setPreview(null)}>✕</Button></div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`${API}/api/documents/${preview.document_id}/pages/${preview.page}.png`} alt="" className="w-full rounded-xl border border-line bg-white" />
        </aside>
      )}
    </div>
  );
}
