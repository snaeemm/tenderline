"use client";

export default function ThemeToggle() {
  return (
    <button
      aria-label="Switch between light and dark theme"
      onClick={() => {
        const el = document.documentElement;
        const next = el.dataset.theme === "light" ? "dark" : "light";
        el.dataset.theme = next;
        try { localStorage.setItem("fbr.theme", next); } catch { /* storage blocked */ }
      }}
      className="rounded-md border border-line-strong px-2.5 py-1 text-xs text-muted hover:text-ink"
    >
      Theme
    </button>
  );
}
