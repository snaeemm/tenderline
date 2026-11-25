import type { ReactNode } from "react";

const tone = {
  crit: "bg-crit-soft text-crit border-crit/20",
  warn: "bg-warn-soft text-warn border-warn/20",
  ok: "bg-ok-soft text-ok border-ok/20",
  info: "bg-brand-soft text-brand border-brand/20",
  muted: "bg-panel text-muted border-line",
} as const;
export type Tone = keyof typeof tone;

export function Badge({ children, t = "muted", title }: { children: ReactNode; t?: Tone; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-px text-[11px] font-medium ${tone[t]}`}>
      {children}
    </span>
  );
}

export function Button({ children, variant = "secondary", className = "", ...p }:
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost" }) {
  const v = {
    primary: "bg-grad border-transparent font-semibold hover:brightness-110 hover:-translate-y-px",
    secondary: "glass text-ink border-line hover:border-brand/50 hover:-translate-y-px",
    danger: "bg-crit-soft text-crit border-crit/40 hover:border-crit",
    ghost: "bg-transparent text-muted hover:text-ink border-transparent",
  }[variant];
  return (
    <button {...p} className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${v} ${className}`}>
      {children}
    </button>
  );
}

export function Spinner() {
  return <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />;
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-crit/40 bg-crit-soft p-3 text-sm text-crit">
      <span className="flex-1">{error}</span>
      {onRetry && <Button onClick={onRetry} variant="danger">Retry</Button>}
    </div>
  );
}

export function statusTone(status: string, corrected?: boolean): Tone {
  if (corrected) return "info";
  return ({ found: "ok", ambiguous: "warn", missing: "warn", unverified: "crit", unreadable: "crit" } as Record<string, Tone>)[status] ?? "muted";
}
