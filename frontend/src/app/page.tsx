"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type Tender, type TenderListItem } from "@/lib/api";
import { Badge, Button, ErrorBox, Spinner } from "@/components/ui";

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
    <div className="mx-auto w-full max-w-5xl px-6 pb-12">
      <section className="rise py-[clamp(36px,8vh,88px)] text-center">
        <p className="mb-3 text-xs uppercase tracking-[.2em] text-muted">Procurement review workspace</p>
        <h1 className="mx-auto max-w-3xl text-[clamp(28px,5vw,46px)] font-bold leading-tight tracking-tight">
          Compare supplier bids with <span className="text-grad">evidence on every number</span>
        </h1>
        <p className="mx-auto mt-4 max-w-2xl leading-relaxed text-muted">
          Extract bid facts with page-level citations, compare suppliers on a like-for-like scope, correct values with an
          audit trail, and export a reviewed brief. Award decisions stay with you.
        </p>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="glass grad-ring rise rounded-[18px] border border-line p-6 shadow-soft">
          <p className="text-[11px] uppercase tracking-[.08em] text-gold">Demo · fictional</p>
          <h2 className="mt-1 text-lg font-semibold">Bus depot maintenance package</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            A fictional tender brief and three supplier bids: a low bid that excludes emergency call-outs, a bid with
            no warranty terms, and a bid with inconsistent VAT arithmetic.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="primary" data-testid="open-demo" onClick={() => openDemo(false)} disabled={!!busy}>
              {busy === "demo" && <Spinner />} Open demo workspace
            </Button>
            <Button onClick={() => openDemo(true)} disabled={!!busy} title="Discard reviewer changes and start the demo again">
              {busy === "reset" && <Spinner />} Reset demo
            </Button>
          </div>
        </section>
        <form onSubmit={create} className="glass rise rounded-[18px] border border-line p-6 shadow-soft">
          <p className="text-[11px] uppercase tracking-[.08em] text-muted">Your documents</p>
          <h2 className="mt-1 text-lg font-semibold">New workspace</h2>
          <p className="mt-1 text-sm text-muted">Upload your own tender brief and supplier bids (text-based PDF).</p>
          <div className="mt-5 flex gap-2">
            <input required minLength={3} value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Tender name or reference"
              className="flex-1 rounded-full border border-line bg-panel px-4 py-1.5 text-ink placeholder:text-muted focus:border-brand/60" />
            <Button type="submit" disabled={!!busy || name.length < 3}>{busy === "create" && <Spinner />} Create</Button>
          </div>
        </form>
      </div>

      {err && <div className="mt-6"><ErrorBox error={err} onRetry={() => { setErr(null); load(); }} /></div>}

      <h2 className="mt-10 text-[11px] font-semibold uppercase tracking-[.08em] text-muted">Saved workspaces</h2>
      <ul className="glass mt-2 divide-y divide-line overflow-hidden rounded-[18px] border border-line">
        {tenders === null && !err && <li className="p-4 text-muted"><Spinner /> Loading…</li>}
        {tenders?.length === 0 && <li className="p-4 text-muted">No workspaces yet. Open the demo to start.</li>}
        {tenders?.map((t) => (
          <li key={t.id}>
            <Link href={`/workspace?id=${t.id}`} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-brand-soft">
              <span className="font-medium">{t.name}</span>
              {t.is_demo ? <Badge t="info">demo</Badge> : null}
              <span className="ml-auto text-xs text-muted">{t.document_count} documents · {new Date(t.created_at).toLocaleString()}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
