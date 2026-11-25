import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import HealthPill from "@/components/HealthPill";
import ReviewerName from "@/components/ReviewerName";

export const metadata: Metadata = {
  title: "Fleet Bid Review",
  description: "Portfolio prototype for evidence-backed supplier bid review. Fictional data; not affiliated with Dubai RTA.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <header className="flex items-center gap-4 border-b border-line bg-ink px-4 py-2 text-white">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="inline-block h-5 w-5 rounded-sm bg-brand" aria-hidden />
            Fleet Bid Review
          </Link>
          <span className="hidden text-xs text-white/60 md:inline">Supplier bid review workspace</span>
          <div className="ml-auto flex items-center gap-3">
            <HealthPill />
            <ReviewerName />
          </div>
        </header>
        <div role="note" className="border-b border-warn/30 bg-warn-soft px-4 py-1 text-xs text-warn">
          Independent portfolio prototype. All suppliers, bids and figures are fictional. Not commissioned, endorsed or
          used by Dubai RTA. Award decisions and supplier communications stay with the reviewer.
        </div>
        <main className="flex min-h-0 flex-1 flex-col">{children}</main>
      </body>
    </html>
  );
}
