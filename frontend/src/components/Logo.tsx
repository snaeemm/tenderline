// Shield + check + document line: same family as the Gov Policy Copilot mark.
export default function Logo() {
  return (
    <div className="glass grid h-10 w-10 place-items-center rounded-xl border border-line shadow-soft" aria-hidden>
      <svg viewBox="0 0 32 32" className="h-[26px] w-[26px]">
        <defs>
          <linearGradient id="fbr-lg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#34d399" /><stop offset="1" stopColor="#e3b75b" />
          </linearGradient>
        </defs>
        <path d="M16 3 4 8v8c0 7 5 11.5 12 13 7-1.5 12-6 12-13V8L16 3Z" fill="none" stroke="url(#fbr-lg)" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M11 12.5h10M11 16.5h6" stroke="url(#fbr-lg)" strokeWidth="2.2" strokeLinecap="round" />
        <path d="m17.5 20 2 2 4-4.5" fill="none" stroke="url(#fbr-lg)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
