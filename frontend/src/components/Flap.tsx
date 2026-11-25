"use client";
import { useEffect, useState } from "react";

const CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,-";

/** Split-flap departure-board text: each character cycles, then settles, left to right. */
export default function Flap({ text, delay = 0, className = "" }: { text: string; delay?: number; className?: string }) {
  const target = text.toUpperCase();
  const [shown, setShown] = useState(() => target.replace(/[^ ]/g, " "));
  const [settled, setSettled] = useState(0);
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    let frame = reduce ? 2 * target.length : 0;
    const start = setTimeout(() => {
      const iv = setInterval(() => {
        frame++;
        const done = Math.min(target.length, Math.floor(frame / 2));
        setSettled(done);
        setShown(target.split("").map((ch, i) => (i < done || ch === " " ? ch : CHARS[Math.floor(Math.random() * CHARS.length)])).join(""));
        if (done >= target.length) clearInterval(iv);
      }, 38);
    }, reduce ? 0 : delay);
    return () => clearTimeout(start);
  }, [target, delay]);
  return (
    <span className={`inline-flex ${className}`} aria-label={text}>
      {shown.split("").map((ch, i) => (
        <span key={i} aria-hidden className={`flap ${i < settled ? "settle" : ""}`}>{ch === " " ? " " : ch}</span>
      ))}
    </span>
  );
}
