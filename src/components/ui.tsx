import type { ReactNode } from "react";

export function PageHeader({ title, sub, badge }: { title: string; sub?: string; badge?: ReactNode }) {
  return (
    <header className="mb-6">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {badge}
      </div>
      {sub && <p className="mt-1 text-sm text-muted max-w-3xl">{sub}</p>}
    </header>
  );
}

export function Card({ title, children, className = "", right }: { title?: string; children: ReactNode; className?: string; right?: ReactNode }) {
  return (
    <section className={`rounded-lg border border-line bg-panel p-4 ${className}`}>
      {title && (
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-medium text-muted uppercase tracking-wide">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: "good" | "bad" | "warn" }) {
  const color = tone === "good" ? "text-accent" : tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : "text-text";
  return (
    <div>
      <div className="text-xs text-muted">{label}</div>
      <div className={`num text-lg ${color}`}>{value}</div>
    </div>
  );
}

const BADGE = {
  green: "bg-accent/15 text-accent border-accent/30",
  blue: "bg-accent-2/15 text-accent-2 border-accent-2/30",
  amber: "bg-warn/15 text-warn border-warn/30",
  red: "bg-bad/15 text-bad border-bad/30",
  gray: "bg-panel-2 text-muted border-line",
};

export function Badge({ children, color = "gray" }: { children: ReactNode; color?: keyof typeof BADGE }) {
  return <span className={`inline-block rounded border px-1.5 py-0.5 text-[11px] font-medium ${BADGE[color]}`}>{children}</span>;
}

export function Notice({ children, tone = "amber" }: { children: ReactNode; tone?: "amber" | "blue" }) {
  return (
    <div className={`rounded-md border px-3 py-2 text-xs leading-relaxed ${tone === "amber" ? "border-warn/30 bg-warn/5 text-warn" : "border-accent-2/30 bg-accent-2/5 text-accent-2"}`}>
      {children}
    </div>
  );
}

export const fmt = {
  money: (n: number, ccy = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency: ccy, maximumFractionDigits: 2 }).format(n),
  pct: (n: number) => `${n >= 0 ? "" : ""}${n.toFixed(2)}%`,
  num: (n: number, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : "∞"),
};
