import type { ReactNode } from "react";
import Link from "next/link";

export function Section({ id, eyebrow, title, sub, children, className = "" }: { id?: string; eyebrow?: string; title: string; sub?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <section id={id} className={`mx-auto max-w-6xl scroll-mt-20 px-5 py-16 sm:py-20 ${className}`}>
      <div className="max-w-2xl">
        {eyebrow && <div className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-accent">{eyebrow}</div>}
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
        {sub && <p className="mt-3 text-muted">{sub}</p>}
      </div>
      {children && <div className="mt-10">{children}</div>}
    </section>
  );
}

export function PageHero({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return (
    <div className="border-b border-line bg-[radial-gradient(ellipse_at_top,rgba(63,182,139,0.10),transparent_60%)]">
      <div className="mx-auto max-w-6xl px-5 pb-12 pt-16 sm:pt-20">
        <div className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-accent">{eyebrow}</div>
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">{sub}</p>
      </div>
    </div>
  );
}

export function CtaBand({ title = "Your next idea deserves a fair test.", sub = "Open the Strategy Lab and run it on years of real candles. No sign-up needed." }: { title?: string; sub?: string }) {
  return (
    <div className="mx-auto max-w-6xl px-5 pb-20">
      <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-accent/30 bg-[linear-gradient(120deg,rgba(63,182,139,0.14),rgba(76,141,255,0.10))] p-8 sm:flex-row sm:items-center sm:p-10">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="mt-2 text-muted">{sub}</p>
        </div>
        <div className="flex shrink-0 gap-3">
          <Link href="/strategy-lab" className="rounded-md bg-accent px-4 py-2.5 font-medium text-bg hover:opacity-90">Start backtesting</Link>
          <Link href="/chart" className="rounded-md border border-line px-4 py-2.5 hover:border-text/40">Open chart replay</Link>
        </div>
      </div>
    </div>
  );
}

const STATUS = {
  live: { label: "Live", cls: "border-accent/30 bg-accent/10 text-accent" },
  partial: { label: "Partly live", cls: "border-accent-2/30 bg-accent-2/10 text-accent-2" },
  planned: { label: "Coming", cls: "border-warn/30 bg-warn/10 text-warn" },
} as const;

export type Status = keyof typeof STATUS;

export function StatusPill({ status }: { status: Status }) {
  const s = STATUS[status];
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${s.cls}`}>{s.label}</span>;
}
