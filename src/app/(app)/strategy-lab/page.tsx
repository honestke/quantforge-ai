import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui";
import { StrategyLab } from "./strategy-lab";

export const metadata: Metadata = { title: "Strategy Lab" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Strategy Lab"
        sub="Backtest on real market data with fees, spread and slippage. Signals fill at the next bar's open, so there is no look-ahead."
      />
      <Suspense fallback={<div className="text-sm text-muted">Loading lab…</div>}>
        <StrategyLab />
      </Suspense>
    </>
  );
}
