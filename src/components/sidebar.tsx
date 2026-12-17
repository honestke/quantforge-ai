"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV: { href: string; label: string; status?: "planned" }[] = [
  { href: "/", label: "Dashboard" },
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
  { href: "/pricing", label: "Plans" },
  { href: "/login", label: "Sign in" },
];

export function Sidebar() {
  const path = usePathname();
  return (
    <aside className="w-56 shrink-0 border-r border-line bg-panel hidden md:flex flex-col">
      <div className="px-5 py-5 border-b border-line">
        <div className="text-lg font-semibold tracking-tight">
          Quant<span className="text-accent">Forge</span> AI
        </div>
        <div className="text-xs text-muted">Quantitative trading ecosystem</div>
      </div>
      <nav className="flex-1 py-3">
        {NAV.map((n) => {
          const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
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
      <div className="px-5 py-4 text-[11px] leading-snug text-muted border-t border-line">
        Trading involves substantial risk of loss. Nothing here is investment advice.
      </div>
    </aside>
  );
}
