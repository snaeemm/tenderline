import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import HealthPill from "@/components/HealthPill";
import Logo from "@/components/Logo";
import ReviewerName from "@/components/ReviewerName";
import ThemeToggle from "@/components/ThemeToggle";
import Spotlight from "@/components/Spotlight";

export const metadata: Metadata = {
  title: "Tenderline · Bid review",
  description: "Portfolio prototype for evidence-backed supplier bid review. Fictional data; not affiliated with Dubai RTA.",
  icons: { icon: "/favicon.svg" },
};
export const viewport: Viewport = { themeColor: "#0a0a0a" };

const themeScript = `try{var t=localStorage.getItem("fbr.theme");if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Inter+Tight:wght@500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body className="flex min-h-screen flex-col">
        <Spotlight />
        <header className="nav-bar sticky top-0 z-30 flex items-center gap-4 px-6 py-3 text-ink">
          <Link href="/" aria-label="Tenderline home"><Logo /></Link>
          <span className="hidden border-l border-line pl-4 text-xs text-muted sm:inline">Supplier bid review</span>
          <div className="ml-auto flex items-center gap-4">
            <HealthPill />
            <ReviewerName />
            <ThemeToggle />
          </div>
        </header>
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</main>
        <footer className="border-t border-line px-5 py-2 text-[11px] text-muted">
          Portfolio prototype with fictional suppliers and figures. Not commissioned, endorsed or used by Dubai RTA.
          Award decisions and supplier communications stay with the reviewer.
        </footer>
      </body>
    </html>
  );
}
