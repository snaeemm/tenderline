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
  const dot = (c: string) => <span className={`inline-block h-2 w-2 rounded-full ${c}`} />;
  if (err) return <span className="flex items-center gap-1.5 text-xs text-crit">{dot("bg-crit")}API offline</span>;
  if (!h) return null;
  return h.llm_available
    ? <span className="flex items-center gap-1.5 text-xs text-white/70" title={`${h.llm_provider}: ${h.model}`}>{dot("bg-ok")}Local model ready</span>
    : <span className="flex items-center gap-1.5 text-xs text-warn" title="Start Ollama with `ollama serve`">{dot("bg-warn")}Model offline: manual review only</span>;
}
