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
  if (err) return <span className="rounded-full bg-crit px-2 py-0.5 text-xs">API offline</span>;
  if (!h) return null;
  return h.llm_available ? (
    <span className="rounded-full bg-ok/80 px-2 py-0.5 text-xs" title={`${h.llm_provider}: ${h.model}`}>
      Model online · {h.model}
    </span>
  ) : (
    <span className="rounded-full bg-warn px-2 py-0.5 text-xs" title="Start Ollama with `ollama serve`">
      Model offline · precomputed demo + manual review
    </span>
  );
}
