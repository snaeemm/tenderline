// Route line with three stops; the last stop is a checked "reviewed" mark.
export default function Logo() {
  return (
    <div className="grid h-10 w-10 place-items-center rounded-xl bg-grad shadow-soft" aria-hidden>
      <svg viewBox="0 0 32 32" className="h-6 w-6" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 24c4 0 4-8 10-8s6-8 10-8" strokeWidth="2.4" />
        <circle cx="6" cy="24" r="2.6" fill="currentColor" stroke="none" />
        <circle cx="16" cy="16" r="2.6" fill="currentColor" stroke="none" />
        <circle cx="26" cy="8" r="4.2" strokeWidth="2" />
        <path d="m24.2 8 1.3 1.3 2.4-2.6" strokeWidth="1.8" />
      </svg>
    </div>
  );
}
