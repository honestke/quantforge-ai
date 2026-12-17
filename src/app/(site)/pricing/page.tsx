import type { Metadata } from "next";
import Link from "next/link";
import { CtaBand, PageHero } from "@/components/site";
import { PLANS } from "@/lib/plans";

export const metadata: Metadata = { title: "Pricing" };

const HIGHLIGHT = "pro";

export default function Page() {
  return (
    <>
      <PageHero eyebrow="Pricing" title="Simple plans that grow with you" sub="Start free. Upgrade when you need more backtests, robots and research tools." />
      <div className="mx-auto max-w-6xl px-5 py-12">
        <div className="mb-8 rounded-lg border border-accent/30 bg-accent/5 px-4 py-3 text-sm text-accent">
          Payments are not switched on yet. While QuantForge is in beta, everything in the app is free to use. The prices below are the planned plans.
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {PLANS.map((p) => {
            const hot = p.id === HIGHLIGHT;
            return (
              <div key={p.id} className={`flex flex-col rounded-xl border p-5 ${hot ? "border-accent/60 bg-accent/5" : "border-line bg-panel"}`}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-medium">{p.name}</h2>
                  {hot && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-bg">Most popular</span>}
                </div>
                <div className="num mt-3 text-3xl">
                  {p.priceMonthly === null ? "Custom" : p.priceMonthly === 0 ? "Free" : `$${p.priceMonthly}`}
                  {!!p.priceMonthly && <span className="text-sm text-muted"> /mo</span>}
                </div>
                <div className="num mt-1 text-[11px] text-muted">
                  {Number.isFinite(p.limits.backtestsPerDay) ? `${p.limits.backtestsPerDay.toLocaleString()} backtests/day · ${p.limits.robots} robots` : "Custom limits"}
                </div>
                <ul className="mt-4 flex-1 space-y-2 text-sm text-muted">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-2"><span className="text-accent">✓</span>{f}</li>
                  ))}
                </ul>
                <Link href="/strategy-lab" className={`mt-5 rounded-md py-2 text-center text-sm ${hot ? "bg-accent font-medium text-bg" : "border border-line hover:border-text/40"}`}>
                  {p.priceMonthly === null ? "Talk to us" : "Try it free"}
                </Link>
              </div>
            );
          })}
        </div>
        <p className="mt-6 text-xs text-muted">Plan prices do not include broker trading fees or marketplace purchases.</p>
      </div>
      <CtaBand />
    </>
  );
}
