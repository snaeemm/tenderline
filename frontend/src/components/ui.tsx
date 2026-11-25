import type { ReactNode } from "react";

const tone = {
  crit: "bg-crit-soft text-crit",
  warn: "bg-warn-soft text-warn",
  ok: "bg-ok-soft text-ok",
  info: "bg-brand-soft text-brand",
  muted: "bg-panel text-muted border border-line",
} as const;
export type Tone = keyof typeof tone;

export function Badge({ children, t = "muted", title }: { children: ReactNode; t?: Tone; title?: string }) {
  return <span title={title} className={`inline-flex items-center whitespace-nowrap rounded px-1.5 py-px text-[11px] font-medium ${tone[t]}`}>{children}</span>;
}

/** Small coloured dot used instead of badges where colour alone carries meaning (with a text title). */
export function Dot({ t, title }: { t: "crit" | "warn" | "ok" | "info"; title: string }) {
  const c = { crit: "bg-crit", warn: "bg-warn", ok: "bg-ok", info: "bg-brand" }[t];
  return <span title={title} aria-label={title} className={`inline-block h-2 w-2 shrink-0 rounded-full ${c}`} />;
}

export function Button({ children, variant = "secondary", className = "", ...p }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost" }) {
  const v = {
    primary: "bg-brand text-white dark:text-bg border-brand hover:opacity-90",
    secondary: "bg-surface text-ink border-line-strong hover:bg-panel",
    danger: "bg-surface text-crit border-crit/40 hover:bg-crit-soft",
    ghost: "bg-transparent text-muted border-transparent hover:text-ink",
  }[variant];
  return (
    <button {...p} className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${v} ${className}`}>
      {children}
    </button>
  );
}

export function Spinner() {
  return <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />;
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-md border border-crit/30 bg-crit-soft p-3 text-sm text-crit">
      <span className="flex-1">{error}</span>
      {onRetry && <Button onClick={onRetry} variant="danger">Retry</Button>}
    </div>
  );
}

export function statusTone(status: string, corrected?: boolean): Tone {
  if (corrected) return "info";
  return ({ found: "ok", ambiguous: "warn", missing: "warn", unverified: "crit", unreadable: "crit" } as Record<string, Tone>)[status] ?? "muted";
}

export const STATUS_TEXT: Record<string, string> = {
  found: "Verified against PDF", ambiguous: "Unclear in bid", missing: "Not stated in bid",
  unverified: "Rejected: citation did not check out", unreadable: "Page unreadable",
};
