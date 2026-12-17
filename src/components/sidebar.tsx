"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV: { href: string; label: string; status?: "planned" }[] = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/workspace", label: "Workspace" },
  { href: "/strategy-lab", label: "Strategy Lab" },
  { href: "/robots", label: "Robots & Risk" },
  { href: "/brokers", label: "Connect Broker" },
  { href: "/news", label: "News & Calendar" },
  { href: "/copy-trading", label: "Copy Trading" },
  { href: "/verification", label: "Verification" },
  { href: "/quantum", label: "Quantum Lab" },
  { href: "/community", label: "Community", status: "planned" },
  { href: "/marketplace", label: "Marketplace", status: "planned" },
];

export function Sidebar() {
  const path = usePathname();
  return (
    <aside className="w-56 shrink-0 border-r border-line bg-panel hidden md:flex flex-col">
      <div className="px-5 py-5 border-b border-line">
        <Link href="/" className="block text-lg font-semibold tracking-tight">
          Quant<span className="text-accent">Forge</span> AI
        </Link>
        <div className="text-xs text-muted">Quantitative trading ecosystem</div>
      </div>
      <nav className="flex-1 py-3">
        {NAV.map((n) => {
          const active = path.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={`flex items-center justify-between px-5 py-2 text-sm ${active ? "bg-panel-2 text-text border-l-2 border-accent" : "text-muted hover:text-text"}`}
            >
              {n.label}
              {n.status && <span className="text-[10px] uppercase text-warn">{n.status}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="flex gap-4 border-t border-line px-5 py-3 text-xs text-muted">
        <Link href="/pricing" className="hover:text-text">Plans</Link>
        <Link href="/login" className="hover:text-text">Account</Link>
        <Link href="/" className="hover:text-text">Website</Link>
      </div>
      <div className="px-5 py-4 text-[11px] leading-snug text-muted border-t border-line">
        Trading involves substantial risk of loss. Nothing here is investment advice.
      </div>
    </aside>
  );
}

/** Compact navigation for small screens, where the sidebar is hidden. */
export function MobileNav() {
  const path = usePathname();
  return (
    <div className="border-b border-line bg-panel md:hidden">
      <div className="flex items-center justify-between px-4 py-3">
        <Link href="/" className="font-semibold tracking-tight">
          Quant<span className="text-accent">Forge</span> AI
        </Link>
        <Link href="/login" className="text-xs text-muted">Account</Link>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-2 text-xs">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={`shrink-0 rounded-md px-2.5 py-1.5 ${path.startsWith(n.href) ? "bg-panel-2 text-text" : "text-muted"}`}>
            {n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
