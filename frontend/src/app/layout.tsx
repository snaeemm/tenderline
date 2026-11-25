import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";
import HealthPill from "@/components/HealthPill";
import Logo from "@/components/Logo";
import ReviewerName from "@/components/ReviewerName";
import ThemeToggle from "@/components/ThemeToggle";

export const metadata: Metadata = {
  title: "Fleet Bid Review",
  description: "Portfolio prototype for evidence-backed supplier bid review. Fictional data; not affiliated with Dubai RTA.",
  icons: { icon: "/favicon.svg" },
};
export const viewport: Viewport = { themeColor: "#ffffff" };

const themeScript = `try{var t=localStorage.getItem("fbr.theme");if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="flex min-h-screen flex-col">
        <header className="flex items-center gap-3 border-b border-line bg-surface px-5 py-2.5">
          <Link href="/" className="flex items-center gap-2.5 font-semibold">
            <Logo /> Fleet Bid Review
          </Link>
          <div className="ml-auto flex items-center gap-4">
            <HealthPill />
            <ReviewerName />
            <ThemeToggle />
          </div>
        </header>
        <main className="flex min-h-0 flex-1 flex-col">{children}</main>
        <footer className="border-t border-line px-5 py-2 text-[11px] text-muted">
          Portfolio prototype with fictional suppliers and figures. Not commissioned, endorsed or used by Dubai RTA.
          Award decisions and supplier communications stay with the reviewer.
        </footer>
      </body>
    </html>
  );
}
