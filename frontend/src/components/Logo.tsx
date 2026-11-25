// Tenderline wordmark: a red route bar with a stop, then a condensed wordmark.
export default function Logo() {
  return (
    <span className="flex items-center gap-2">
      <svg viewBox="0 0 28 20" className="h-5 w-7" aria-hidden>
        <rect x="0" y="8" width="20" height="4" fill="var(--brand-red)" />
        <circle cx="22" cy="10" r="5" fill="none" stroke="var(--brand-red)" strokeWidth="3" />
      </svg>
      <span className="font-[family-name:var(--font-display)] text-lg font-bold uppercase tracking-[0.08em] text-white">Tenderline</span>
    </span>
  );
}
