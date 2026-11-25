"use client";
import Flap from "./Flap";

export interface BoardRow { line: string; color: string; supplier: string; total: string; status: string; tone: "ok" | "warn" | "crit"; note?: string }

export default function DepartureBoard({ rows, title = "Bid departures", baseDelay = 0 }: { rows: BoardRow[]; title?: string; baseDelay?: number }) {
  return (
    <div className="board spot overflow-hidden rounded-md border border-line bg-[#09090b] text-[#f2f0ea] shadow-[0_30px_80px_-30px_rgba(0,0,0,.9)]" data-testid="departure-board">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
        <span className="display text-sm font-extrabold uppercase tracking-[0.2em] text-[#ffb000]">{title}</span>
        <span className="mono flex items-center gap-2 text-xs text-white/50"><span className="blink h-2 w-2 rounded-full bg-[#3ddc84]" />LIVE</span>
      </div>
      <div className="mono grid grid-cols-[70px_1fr_auto_auto] gap-x-5 px-5 py-2 text-[10px] uppercase tracking-[0.18em] text-white/40">
        <span>Line</span><span>Supplier</span><span className="text-right">Total AED</span><span>Status</span>
      </div>
      {rows.map((r, i) => (
        <div key={i} className="board-row grid grid-cols-[70px_1fr_auto_auto] items-center gap-x-5 border-white/10 px-5 py-3 last:border-0">
          <span className="mono flex items-center gap-2 text-xs font-bold uppercase" style={{ color: r.color }}>
            <span className="h-3 w-3 rounded-full" style={{ background: r.color }} />{r.line}
          </span>
          <span className="truncate text-sm font-semibold">{r.supplier}</span>
          <span className="text-right text-lg">
            <Flap text={r.total} delay={baseDelay + i * 260} />
            {r.note && <span className="mono block text-[11px] text-[#ff5a4f]">{r.note}</span>}
          </span>
          <span className={`mono rounded-sm px-2 py-1 text-xs font-bold uppercase tracking-wider ${r.tone === "ok" ? "bg-[#3ddc84]/15 text-[#3ddc84]" : r.tone === "warn" ? "bg-[#ff9f43]/15 text-[#ff9f43]" : "alert-pulse bg-[#ff5a4f]/15 text-[#ff5a4f]"}`}>
            {r.status}
          </span>
        </div>
      ))}
    </div>
  );
}
