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
    <div className="mx-auto w-full max-w-5xl px-6 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Tender workspaces</h1>
      <p className="mt-1 max-w-2xl text-muted">
        Extract bid facts with page-level evidence, compare suppliers on a like-for-like scope, correct values with an
        audit trail, and export a reviewed brief. Award decisions stay with you.
      </p>

      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <section className="rounded-lg border border-brand/30 bg-brand-soft p-5">
          <h2 className="font-semibold">Demo: bus depot maintenance package</h2>
          <p className="mt-1 text-sm text-muted">
            A fictional tender brief and three supplier bids: a low bid that excludes emergency call-outs, a bid with
            no warranty terms, and a bid with inconsistent VAT arithmetic.
          </p>
          <div className="mt-4 flex gap-2">
            <Button variant="primary" data-testid="open-demo" onClick={() => openDemo(false)} disabled={!!busy}>
              {busy === "demo" && <Spinner />} Open demo workspace
            </Button>
            <Button onClick={() => openDemo(true)} disabled={!!busy} title="Discard reviewer changes and start the demo again">
              {busy === "reset" && <Spinner />} Reset demo
            </Button>
          </div>
        </section>
        <form onSubmit={create} className="rounded-lg border border-line p-5">
          <h2 className="font-semibold">New workspace</h2>
          <p className="mt-1 text-sm text-muted">Upload your own tender brief and supplier bids (PDF, text-based).</p>
          <div className="mt-4 flex gap-2">
            <input required minLength={3} value={name} onChange={(e) => setName(e.target.value)}
              placeholder="Tender name or reference" className="flex-1 rounded border border-line px-3 py-1.5" />
            <Button type="submit" disabled={!!busy || name.length < 3}>{busy === "create" && <Spinner />} Create</Button>
          </div>
        </form>
      </div>

      {err && <div className="mt-6"><ErrorBox error={err} onRetry={() => { setErr(null); load(); }} /></div>}

      <h2 className="mt-10 text-sm font-semibold uppercase tracking-wide text-muted">Saved workspaces</h2>
      <ul className="mt-2 divide-y divide-line rounded-lg border border-line">
        {tenders === null && !err && <li className="p-4 text-muted"><Spinner /> Loading…</li>}
        {tenders?.length === 0 && <li className="p-4 text-muted">No workspaces yet. Open the demo to start.</li>}
        {tenders?.map((t) => (
          <li key={t.id}>
            <Link href={`/workspace?id=${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-panel">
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
