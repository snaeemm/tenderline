"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type Tender, type TenderListItem } from "@/lib/api";
import { Button, ErrorBox, Spinner } from "@/components/ui";
import RouteArt from "@/components/RouteArt";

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
      <section className="hero-band border-b border-line">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-6 py-12 md:grid-cols-[1.1fr_1fr]">
          <div className="rise">
            <p className="text-sm font-semibold text-signal">Supplier bid review</p>
            <h1 className="mt-2 text-5xl font-bold uppercase leading-[0.95]">Every figure,<br />back to its page.</h1>
            <p className="mt-4 max-w-md text-muted">
              Tenderline reads supplier bids, checks the arithmetic and shows you exactly where each number came from.
              You make the calls; it keeps the record.
            </p>
            <div className="mt-6 flex gap-2">
              <Button variant="primary" data-testid="open-demo" onClick={() => openDemo(false)} disabled={!!busy} className="!px-5 !py-2.5 text-base">
                {busy === "demo" && <Spinner />} Open the demo
              </Button>
              <Button onClick={() => openDemo(true)} disabled={!!busy} title="Discard reviewer changes and start again" className="!py-2.5">
                {busy === "reset" && <Spinner />} Reset demo
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted">Demo: a fictional bus depot maintenance tender with three bids, each hiding a different problem.</p>
          </div>
          <RouteArt className="fade-in w-full max-w-[520px] justify-self-end" />
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-6 py-8">
      <form onSubmit={create} className="card rise rounded-sm border border-line p-5">
        <h2 className="font-semibold">New workspace</h2>
        <p className="mt-1 text-sm text-muted">Create a workspace, then upload a tender brief and supplier bids as PDFs.</p>
        <div className="mt-4 flex max-w-lg gap-2">
          <input required minLength={3} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tender name or reference"
            className="flex-1 rounded-sm border border-line-strong bg-surface px-3 py-1.5" />
          <Button type="submit" disabled={!!busy || name.length < 3}>{busy === "create" && <Spinner />} Create</Button>
        </div>
      </form>

      {err && <div className="mt-4"><ErrorBox error={err} onRetry={() => { setErr(null); load(); }} /></div>}

      <h2 className="mt-8 mb-2 font-semibold">Saved workspaces</h2>
      <ul className="shadow-soft divide-y divide-line overflow-hidden rounded-sm border border-line bg-surface">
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
