"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type Tender, type TenderListItem } from "@/lib/api";
import { Button, ErrorBox, Spinner } from "@/components/ui";
import DepartureBoard from "@/components/DepartureBoard";
import GlowFrame from "@/components/GlowFrame";

export default function Home() {
  const router = useRouter();
  const [tenders, setTenders] = useState<TenderListItem[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState("");

  const load = () => api<TenderListItem[]>("/api/tenders").then(setTenders).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  async function openDemo(reset = false) {
    setBusy(reset ? "reset" : "demo"); setErr(null);
    try {
      const t = await api<Tender>(`/api/demo${reset ? "?reset=true" : ""}`, { method: "POST" });
      router.push(`/workspace?id=${t.id}`);
    } catch (e) { setErr((e as Error).message); setBusy(null); }
  }
  async function create(e: React.FormEvent) {
    e.preventDefault(); setBusy("create"); setErr(null);
    try {
      const t = await api<Tender>("/api/tenders", { method: "POST", body: JSON.stringify({ name }) });
      router.push(`/workspace?id=${t.id}`);
    } catch (e) { setErr((e as Error).message); setBusy(null); }
  }

  return (
    <div className="w-full">
      <section className="hero-band relative overflow-hidden border-b border-line">
        <div className="hero-aurora" aria-hidden />
        <div className="mesh" aria-hidden><span /><span /><span /></div>
        <svg className="neon-routes" viewBox="0 0 1200 600" preserveAspectRatio="none" aria-hidden fill="none" strokeWidth="3" strokeLinecap="round">
          <path d="M-50 480 H300 Q360 480 400 420 L520 220 Q560 160 640 160 H1250" stroke="#ff3b30" style={{ color: "#ff3b30" }} />
          <path d="M-50 300 H500 Q560 300 600 340 L700 440 Q740 480 800 480 H1250" stroke="#ffb000" style={{ color: "#ffb000", animationDelay: "-2.5s" }} />
          <path d="M260 -50 V180 Q260 240 320 240 H900 Q960 240 960 300 V650" stroke="#1fa363" style={{ color: "#1fa363", animationDelay: "-5s" }} />
        </svg>
        <div className="relative z-[1] mx-auto max-w-6xl px-6 pb-14 pt-14">
          <div className="rise">
            <p className="mono text-xs font-bold uppercase tracking-[0.25em] text-[var(--accent)]">Bid control room</p>
            <h1 className="mt-3 text-[clamp(36px,5.2vw,72px)] font-semibold leading-[1.02] tracking-[-0.035em]">
              Every bid is a line.<br /><span className="sweep">Every issue,</span> a service alert.
            </h1>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button variant="primary" data-testid="open-demo" onClick={() => openDemo(false)} disabled={!!busy} className="!px-6 !py-3 text-base">
                {busy === "demo" && <Spinner />} Open the demo →
              </Button>
              <Button onClick={() => openDemo(true)} disabled={!!busy} title="Discard reviewer changes and start again" className="!py-3">
                {busy === "reset" && <Spinner />} Reset demo
              </Button>
              <span className="mono text-xs text-muted">3 fictional bids · 3 hidden problems</span>
            </div>
          </div>
          <div className="rise mt-10" style={{ animationDelay: "200ms" }}>
            <GlowFrame><DepartureBoard baseDelay={500} title="Demo · Bus depot maintenance" rows={[
              { line: "Coral", color: "#d26a5c", supplier: "Falcon Fleet Services", total: "1,942,500.00", status: "Scope gap", tone: "crit" },
              { line: "Sage", color: "#5fae8f", supplier: "Desert Line Mobility", total: "2,425,500.00", status: "No warranty", tone: "warn" },
              { line: "Steel", color: "#7b9bd1", supplier: "Gulf Axle Technical", total: "2,257,000.00", status: "VAT error", tone: "crit", note: "calc 2,247,000.00" },
            ]} /></GlowFrame>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-6 py-8">
      <form onSubmit={create} className="card rise rounded-lg border border-line p-5">
        <h2 className="font-semibold">New workspace</h2>
        <p className="mt-1 text-sm text-muted">Create a workspace, then upload a tender brief and supplier bids as PDFs.</p>
        <div className="mt-4 flex max-w-lg gap-2">
          <input required minLength={3} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tender name or reference"
            className="flex-1 rounded-lg border border-line-strong bg-surface px-3 py-1.5" />
          <Button type="submit" disabled={!!busy || name.length < 3}>{busy === "create" && <Spinner />} Create</Button>
        </div>
      </form>

      {err && <div className="mt-4"><ErrorBox error={err} onRetry={() => { setErr(null); load(); }} /></div>}

      <h2 className="mt-8 mb-2 font-semibold">Saved workspaces</h2>
      <ul className="shadow-soft divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
        {tenders === null && !err && <li className="p-4 text-muted"><Spinner /> Loading…</li>}
        {tenders?.length === 0 && <li className="p-4 text-muted">None yet.</li>}
        {tenders?.map((t) => (
          <li key={t.id}>
            <Link href={`/workspace?id=${t.id}`} className="group flex items-center gap-3 px-4 py-3 transition hover:bg-panel">
              <span className="font-medium text-brand">{t.name}</span>
              <span className="ml-auto text-xs text-muted">{t.document_count} documents · {new Date(t.created_at).toLocaleDateString()}</span>
              <span className="text-muted transition group-hover:translate-x-1 group-hover:text-brand" aria-hidden>→</span>
            </Link>
          </li>
        ))}
      </ul>
      </div>
    </div>
  );
}
