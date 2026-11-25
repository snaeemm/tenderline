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
      className="rounded-sm border border-white/25 px-2 py-1 text-xs text-white/70 hover:text-white"
    >
      Theme
    </button>
  );
}
