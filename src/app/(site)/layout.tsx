import type { ReactNode } from "react";
import Link from "next/link";

const LINKS = [
  { href: "/features", label: "Features" },
  { href: "/faq", label: "FAQ" },
  { href: "/about", label: "About" },
];

function Logo() {
  return (
    <Link href="/" className="text-lg font-semibold tracking-tight">
      Quant<span className="text-accent">Forge</span> AI
    </Link>
  );
}

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-5">
          <Logo />
          <nav className="hidden gap-6 text-sm text-muted md:flex">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="hover:text-text">{l.label}</Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <Link href="/login" className="hidden text-muted hover:text-text sm:inline">Sign in</Link>
            <Link href="/chart" className="rounded-md bg-accent px-3.5 py-2 font-medium text-bg hover:opacity-90">Open the app</Link>
            <details className="relative md:hidden">
              <summary className="cursor-pointer list-none rounded-md border border-line px-2.5 py-1.5 text-muted" aria-label="Menu">☰</summary>
              <div className="absolute right-0 mt-2 w-44 rounded-md border border-line bg-panel p-2 shadow-xl">
                {[...LINKS, { href: "/login", label: "Sign in" }].map((l) => (
                  <Link key={l.href} href={l.href} className="block rounded px-3 py-2 text-muted hover:bg-panel-2 hover:text-text">{l.label}</Link>
                ))}
              </div>
            </details>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-line bg-panel">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Logo />
            <p className="mt-2 text-muted">Test the idea on real history first. Trade it second.</p>
          </div>
          <div>
            <div className="mb-2 font-medium">Product</div>
            <ul className="space-y-1.5 text-muted">
              <li><Link href="/features" className="hover:text-text">Features</Link></li>
              <li><Link href="/chart" className="hover:text-text">Chart & Replay</Link></li>
              <li><Link href="/journal" className="hover:text-text">Journal</Link></li>
              <li><Link href="/strategy-lab" className="hover:text-text">Strategy Lab</Link></li>
              <li><Link href="/dashboard" className="hover:text-text">Dashboard</Link></li>
            </ul>
          </div>
          <div>
            <div className="mb-2 font-medium">Company</div>
            <ul className="space-y-1.5 text-muted">
              <li><Link href="/about" className="hover:text-text">About</Link></li>
              <li><Link href="/faq" className="hover:text-text">FAQ</Link></li>
              <li><Link href="/login" className="hover:text-text">Sign in</Link></li>
            </ul>
          </div>
          <div className="text-xs leading-relaxed text-muted">
            <div className="mb-2 text-sm font-medium text-text">Risk warning</div>
            Trading leveraged products and crypto carries a high risk of losing money. Backtests and simulated results are hypothetical and do not guarantee future returns. Nothing on this site is investment advice.
          </div>
        </div>
        <div className="border-t border-line py-4 text-center text-[11px] text-muted">
          Charts by TradingView Lightweight Charts · Market data from Binance public market data
        </div>
      </footer>
    </div>
  );
}
