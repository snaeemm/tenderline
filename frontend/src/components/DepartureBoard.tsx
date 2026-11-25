"use client";
import Flap from "./Flap";

export interface BoardRow { line: string; color: string; supplier: string; total: string; status: string; tone: "ok" | "warn" | "crit"; note?: string }

export default function DepartureBoard({ rows, title = "Bid departures", baseDelay = 0 }: { rows: BoardRow[]; title?: string; baseDelay?: number }) {
  return (
    <div className="board spot overflow-hidden rounded-md border border-line bg-[#0d0d0d] text-[#f4f4f2] shadow-[0_30px_70px_-35px_rgba(0,0,0,.9)]" data-testid="departure-board">
      <div className="flex items-center justify-between border-b border-white/[.06] px-5 py-3">
        <span className="display text-sm font-medium text-[#c9a86a]">{title}</span>
        <span className="mono flex items-center gap-2 text-xs text-white/50"><span className="blink h-1.5 w-1.5 rounded-full bg-[#86c4a1]" />LIVE</span>
      </div>
      <div className="mono grid grid-cols-[70px_1fr_auto_auto] gap-x-5 px-5 py-2 text-[10px] uppercase tracking-[0.18em] text-white/40">
        <span>Line</span><span>Supplier</span><span className="text-right">Total AED</span><span>Status</span>
      </div>
      {rows.map((r, i) => (
        <div key={i} className="board-row grid grid-cols-[70px_1fr_auto_auto] items-center gap-x-5 border-white/10 px-5 py-3 last:border-0">
          <span className="mono flex items-center gap-2 text-xs uppercase tracking-wider text-white/60">
            <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />{r.line}
          </span>
          <span className="truncate text-[15px] font-medium">{r.supplier}</span>
          <span className="text-right text-lg">
            <Flap text={r.total} delay={baseDelay + i * 260} />
            {r.note && <span className="mono block text-[11px] text-[#e0786a]">{r.note}</span>}
          </span>
          <span className={`mono rounded-full px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider ${r.tone === "ok" ? "text-[#86c4a1] ring-1 ring-[#86c4a1]/30" : r.tone === "warn" ? "text-[#d9a35b] ring-1 ring-[#d9a35b]/30" : "text-[#e0786a] ring-1 ring-[#e0786a]/30"}`}>
            {r.status}
          </span>
        </div>
      ))}
    </div>
  );
}
