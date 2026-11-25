"use client";
import { setReviewer, useReviewer } from "@/lib/reviewer";

export default function ReviewerName() {
  const name = useReviewer();
  return (
    <label className="flex items-center gap-2 text-xs text-white/70">
      Reviewer
      <input data-testid="reviewer-name" value={name} onChange={(e) => setReviewer(e.target.value)} placeholder="Your name"
        className="w-36 rounded-sm border border-white/25 bg-white/10 px-2 py-1 text-sm text-white placeholder:text-white/40" />
    </label>
  );
}
