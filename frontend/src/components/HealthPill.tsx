"use client";
import { useEffect, useState } from "react";
import { api, type Health } from "@/lib/api";

export default function HealthPill() {
  const [h, setH] = useState<Health | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () => api<Health>("/api/health").then((x) => { if (live) { setH(x); setErr(false); } })
      .catch(() => live && setErr(true));
    load();
    const t = setInterval(load, 15000);
    return () => { live = false; clearInterval(t); };
  }, []);
  if (err) return <span className="rounded-full border border-crit/50 bg-crit-soft px-3 py-1 text-xs text-crit">API offline</span>;
  if (!h) return null;
  return h.llm_available ? (
    <span className="flex items-center gap-1.5 rounded-full border border-ok/40 bg-ok-soft px-3 py-1 text-xs text-ok" title={`${h.llm_provider}: ${h.model}`}>
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ok" />Model online · {h.model}
    </span>
  ) : (
    <span className="rounded-full border border-warn/50 bg-warn-soft px-3 py-1 text-xs text-warn" title="Start Ollama with `ollama serve`">
      Model offline · precomputed demo + manual review
    </span>
  );
}
