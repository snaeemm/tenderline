"use client";

export default function ThemeToggle() {
  return (
    <button
      aria-label="Toggle light or dark theme"
      title="Toggle theme"
      onClick={() => {
        const el = document.documentElement;
        const next = el.dataset.theme === "light" ? "dark" : "light";
        el.dataset.theme = next;
        try { localStorage.setItem("fbr.theme", next); } catch { /* storage blocked */ }
      }}
      className="glass rounded-full border border-line px-3 py-1.5 text-sm text-ink transition hover:-translate-y-px hover:border-brand/50"
    >
      ◐
    </button>
  );
}
