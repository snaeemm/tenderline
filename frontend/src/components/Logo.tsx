// Tenderline wordmark: a red route bar with a stop, then a condensed wordmark.
export default function Logo() {
  return (
    <span className="flex items-center gap-2">
      <svg viewBox="0 0 28 20" className="h-5 w-7" aria-hidden>
        <rect x="0" y="9" width="19" height="2" rx="1" fill="var(--accent)" />
        <circle cx="22" cy="10" r="4.5" fill="none" stroke="var(--accent)" strokeWidth="2" />
      </svg>
      <span className="font-[family-name:var(--font-display)] text-[17px] font-semibold tracking-tight text-ink">Tenderline</span>
    </span>
  );
}
