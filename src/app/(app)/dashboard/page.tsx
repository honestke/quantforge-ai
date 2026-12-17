import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, Notice, PageHeader, Stat, fmt } from "@/components/ui";
import { EquityChart } from "@/components/equity-chart";
import { costPreset, runBacktest } from "@/lib/backtest/engine";
import { defaultParams, maCrossover } from "@/lib/backtest/strategies";
import { syntheticSeries, type Bar } from "@/lib/market/data";
import { getBinanceBars } from "@/lib/market/cached";

export const metadata: Metadata = { title: "Dashboard" };

const START = [
  { href: "/strategy-lab", name: "Strategy Lab", desc: "Pick a market and a strategy, then backtest it on real candles." },
  { href: "/workspace", name: "Workspace", desc: "Your saved backtests, ready to reopen." },
];

async function sampleBars(): Promise<{ bars: Bar[]; real: boolean }> {
  try {
    const { bars } = await getBinanceBars("BTCUSDT", "1d", 1500);
    if (bars.length > 200) return { bars, real: true };
  } catch {}
  return { bars: syntheticSeries({ bars: 2000, seed: 11 }), real: false };
}

export default async function Dashboard() {
  const { bars, real } = await sampleBars();
  const bt = runBacktest(bars, maCrossover, defaultParams(maCrossover), {
    initialCapital: 10_000,
    ...(real ? { ...costPreset("crypto-spot", bars[bars.length - 1].close), symbol: "BTCUSDT" } : {}),
  });
  const buyHold = (bars[bars.length - 1].close / bars[0].open - 1) * 100;
  const m = bt.metrics;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" sub="Test an idea on real market history before you trade it." />

      <div className="grid gap-4 sm:grid-cols-2">
        {START.map((s) => (
          <Link key={s.href} href={s.href} className="rounded-lg border border-line bg-panel p-5 hover:border-accent/50">
            <div className="font-medium">{s.name} →</div>
            <div className="mt-1 text-sm text-muted">{s.desc}</div>
          </Link>
        ))}
      </div>

      {!real && <Notice>Market data is unavailable right now, so the example below uses a synthetic series.</Notice>}

      <Card title={real ? "Example: MA crossover on BTC/USDT, daily" : "Example: MA crossover (synthetic)"} right={<Badge color={real ? "green" : "amber"}>{real ? "Real data" : "Synthetic"}</Badge>}>
        <EquityChart points={bt.equity} />
        <div className="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-4 xl:grid-cols-7">
          <Stat label="Net return" value={fmt.pct(m.returnPct)} tone={m.returnPct >= 0 ? "good" : "bad"} />
          <Stat label="Buy & hold" value={fmt.pct(buyHold)} />
          <Stat label="Max drawdown" value={fmt.pct(m.maxDrawdownPct)} tone="warn" />
          <Stat label="Trades" value={m.trades} />
          <Stat label="Win rate" value={fmt.pct(m.winRate)} />
          <Stat label="Profit factor" value={fmt.num(m.profitFactor)} />
          <Stat label="Sharpe" value={fmt.num(m.sharpe)} />
        </div>
        <p className="mt-3 text-[11px] text-muted">Hypothetical result with 0.1% fees per side. Past prices do not predict future ones.</p>
      </Card>
    </div>
  );
}
