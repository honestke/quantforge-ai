import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui";
import { PLANS } from "@/lib/plans";

export const metadata: Metadata = { title: "Plans" };

export default function Page() {
  return (
    <div className="space-y-4">
      <PageHeader title="Plans" sub="Subscription charges are separate from broker trading fees and marketplace purchases. Administrators set prices and limits; these are defaults." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {PLANS.map((p) => (
          <Card key={p.id} title={p.name}>
            <div className="num text-2xl">{p.priceMonthly === null ? "Contact" : p.priceMonthly === 0 ? "Free" : `$${p.priceMonthly}`}<span className="text-xs text-muted">{p.priceMonthly ? " /mo" : ""}</span></div>
            <ul className="mt-3 space-y-1 text-sm text-muted">{p.features.map((f) => <li key={f}>· {f}</li>)}</ul>
            <div className="mt-3 text-[11px] text-muted num">
              {Number.isFinite(p.limits.backtestsPerDay) ? `${p.limits.backtestsPerDay} backtests/day · ${p.limits.robots} robots` : "Custom limits"}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
