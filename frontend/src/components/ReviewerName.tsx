"use client";
import { setReviewer, useReviewer } from "@/lib/reviewer";

export default function ReviewerName() {
  const name = useReviewer();
  return (
    <label className="flex items-center gap-2 text-xs text-muted">
      Reviewer
      <input data-testid="reviewer-name" value={name} onChange={(e) => setReviewer(e.target.value)} placeholder="Your name"
        className="w-36 rounded-md border border-line-strong bg-surface px-2.5 py-1 text-sm text-ink placeholder:text-muted" />
    </label>
  );
}
