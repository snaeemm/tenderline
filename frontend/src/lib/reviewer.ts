"use client";
import { useSyncExternalStore } from "react";

const KEY = "fbr.reviewer";
const listeners = new Set<() => void>();

export function getReviewer(): string {
  try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; }
}
export function setReviewer(name: string) {
  try { localStorage.setItem(KEY, name); } catch { /* storage blocked */ }
  listeners.forEach((l) => l());
}
export function useReviewer(): string {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    getReviewer,
    () => "",
  );
}
