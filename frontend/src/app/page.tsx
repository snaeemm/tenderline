"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type Tender, type TenderListItem } from "@/lib/api";
import { Button, ErrorBox, Spinner } from "@/components/ui";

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
    <div className="mx-auto w-full max-w-4xl px-6 py-8">
      <h1 className="text-xl font-semibold">Tender workspaces</h1>
      <p className="mt-1 text-muted">Review supplier bids side by side. Every figure links back to the page it came from.</p>

      <section className="mt-6 rounded-lg border border-line bg-surface p-5">
        <h2 className="font-semibold">Demo: bus depot maintenance package</h2>
        <p className="mt-1 text-sm text-muted">
          A fictional tender and three bids. One leaves out emergency call-outs, one has no warranty terms, and one has a
          VAT calculation error.
        </p>
        <div className="mt-4 flex gap-2">
          <Button variant="primary" data-testid="open-demo" onClick={() => openDemo(false)} disabled={!!busy}>
            {busy === "demo" && <Spinner />} Open demo
          </Button>
          <Button onClick={() => openDemo(true)} disabled={!!busy} title="Discard reviewer changes and start again">
            {busy === "reset" && <Spinner />} Reset demo
          </Button>
        </div>
      </section>

      <form onSubmit={create} className="mt-4 rounded-lg border border-line bg-surface p-5">
        <h2 className="font-semibold">New workspace</h2>
        <p className="mt-1 text-sm text-muted">Create a workspace, then upload a tender brief and supplier bids as PDFs.</p>
        <div className="mt-4 flex max-w-lg gap-2">
          <input required minLength={3} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tender name or reference"
            className="flex-1 rounded-md border border-line-strong bg-surface px-3 py-1.5" />
          <Button type="submit" disabled={!!busy || name.length < 3}>{busy === "create" && <Spinner />} Create</Button>
        </div>
      </form>

      {err && <div className="mt-4"><ErrorBox error={err} onRetry={() => { setErr(null); load(); }} /></div>}

      <h2 className="mt-8 mb-2 font-semibold">Saved workspaces</h2>
      <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
        {tenders === null && !err && <li className="p-4 text-muted"><Spinner /> Loading…</li>}
        {tenders?.length === 0 && <li className="p-4 text-muted">None yet.</li>}
        {tenders?.map((t) => (
          <li key={t.id}>
            <Link href={`/workspace?id=${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-panel">
              <span className="font-medium text-brand">{t.name}</span>
              <span className="ml-auto text-xs text-muted">{t.document_count} documents · {new Date(t.created_at).toLocaleDateString()}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
