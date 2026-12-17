import type { Metadata } from "next";
import { CtaBand, PageHero, Section } from "@/components/site";

export const metadata: Metadata = { title: "About" };

export default function Page() {
  return (
    <>
      <PageHero eyebrow="About" title="Built for traders who want the truth about their strategy" sub="QuantForge brings strategy research, testing and execution into one place, with honest labels on everything." />
      <Section title="What we believe" sub="A trading tool should make it harder to fool yourself, not easier. So backtests use real data and real costs, simulated results are always labelled, robots must earn their way to live trading, and your money never leaves your broker.">
        <div className="text-sm text-muted">
          Built on open-source software: Next.js, TradingView Lightweight Charts (Apache-2.0) and Supabase (Apache-2.0). Market data comes from Binance public market data.
        </div>
      </Section>
      <CtaBand />
    </>
  );
}
