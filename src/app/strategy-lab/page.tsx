import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { StrategyLab } from "./strategy-lab";

export const metadata: Metadata = { title: "Strategy Lab" };

export default function Page() {
  return (
    <>
      <PageHeader
        title="Strategy Lab"
        sub="Pick a strategy, tune its parameters and backtest with spread, slippage and commission. Signals fill at the next bar's open, so there is no look-ahead."
      />
      <StrategyLab />
    </>
  );
}
