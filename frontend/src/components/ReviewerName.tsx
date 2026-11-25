"use client";
import { setReviewer, useReviewer } from "@/lib/reviewer";

export default function ReviewerName() {
  const name = useReviewer();
  return (
    <label className="flex items-center gap-2 text-xs text-muted">
      Reviewer
      <input
        data-testid="reviewer-name"
        value={name}
        onChange={(e) => setReviewer(e.target.value)}
        placeholder="Your name"
        className="glass w-36 rounded-full border border-line px-3 py-1.5 text-ink placeholder:text-muted focus:border-brand/60"
      />
    </label>
  );
}
