import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import HealthPill from "@/components/HealthPill";
import Logo from "@/components/Logo";
import ReviewerName from "@/components/ReviewerName";
import ThemeToggle from "@/components/ThemeToggle";

export const metadata: Metadata = {
  title: "Fleet Bid Review · Supplier bid review workspace",
  description: "Portfolio prototype for evidence-backed supplier bid review. Fictional data; not affiliated with Dubai RTA.",
  icons: { icon: "/favicon.svg" },
};
export const viewport: Viewport = { themeColor: "#070b14" };

// Applied before paint so a saved light theme doesn't flash dark.
const themeScript = `try{var t=localStorage.getItem("fbr.theme");if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="flex min-h-screen flex-col">
        <div className="aurora" aria-hidden><span /><span /><span /></div>
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-gradient-to-b from-bg to-bg/40 px-[clamp(16px,3vw,32px)] py-3 backdrop-blur-xl">
          <Link href="/" className="flex min-w-0 items-center gap-3">
            <Logo />
            <div className="min-w-0">
              <div className="font-bold tracking-tight">Fleet Bid Review</div>
              <div className="hidden truncate text-xs text-muted sm:block">Evidence-backed supplier bid review</div>
            </div>
          </Link>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            <HealthPill />
            <ReviewerName />
            <ThemeToggle />
          </div>
        </header>
        <main className="relative z-[1] flex min-h-0 flex-1 flex-col">{children}</main>
        <p role="note" className="relative z-[1] px-4 py-2 text-center text-[11px] text-muted">
          Independent portfolio prototype · fictional suppliers, bids and figures · not commissioned, endorsed or used by Dubai RTA ·
          award decisions and supplier communications stay with the reviewer
        </p>
      </body>
    </html>
  );
}
