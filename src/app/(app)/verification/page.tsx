import type { Metadata } from "next";
import { Badge, Card, PageHeader, fmt } from "@/components/ui";
import { Table } from "@/components/table";
import { runBacktest } from "@/lib/backtest/engine";
import { STRATEGIES, defaultParams } from "@/lib/backtest/strategies";
import { syntheticSeries } from "@/lib/market/data";
import { SOURCE_LABELS, rankingScore, type PerformanceRecord, type ResultSource } from "@/lib/performance/verification";

export const metadata: Metadata = { title: "Verification" };

const SOURCE_COLOR: Record<ResultSource, "gray" | "amber" | "blue" | "green"> = {
  "self-reported": "gray",
  backtest: "amber",
  simulated: "amber",
  "forward-test": "blue",
  paper: "blue",
  "broker-verified": "green",
};

export default function Page() {
  const bars = syntheticSeries({ bars: 3000, seed: 21 });
  const start = bars[0].time;
  const end = bars[bars.length - 1].time;
  const records: PerformanceRecord[] = STRATEGIES.map((s, i) => ({
    id: s.id,
    strategyId: s.id,
    source: (["backtest", "simulated", "self-reported"] as const)[i],
    metrics: runBacktest(bars, s, defaultParams(s)).metrics,
    startCapital: 10_000,
    startedAt: start,
    endedAt: end,
    locked: false,
    audit: [],
  })).sort((a, b) => rankingScore(b) - rankingScore(a));

  return (
    <div className="space-y-4">
      <PageHeader title="Strategy Verification & Results" sub="Every result carries its evidence level. Rankings weigh drawdown, sample size, duration and evidence quality, never return alone. Broker-verified records cannot be edited." />
      <Card title="Evidence levels">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(SOURCE_LABELS) as ResultSource[]).map((s) => (
            <div key={s} className="text-xs">
              <Badge color={SOURCE_COLOR[s]}>{SOURCE_LABELS[s].label}</Badge>
              <p className="mt-1 text-muted">{SOURCE_LABELS[s].note}</p>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Example leaderboard (synthetic data)">
        <Table
          head={["Strategy", "Evidence", "Return", "Max DD", "Trades", "Win rate", "PF", "Score"]}
          rows={records.map((r) => [
            STRATEGIES.find((s) => s.id === r.strategyId)!.name,
            <Badge key="b" color={SOURCE_COLOR[r.source]}>{SOURCE_LABELS[r.source].label}</Badge>,
            fmt.pct(r.metrics.returnPct),
            fmt.pct(r.metrics.maxDrawdownPct),
            r.metrics.trades,
            fmt.pct(r.metrics.winRate),
            fmt.num(r.metrics.profitFactor),
            fmt.num(rankingScore(r), 3),
          ])}
        />
        <p className="mt-2 text-xs text-muted">Score = (return ÷ max drawdown + 0.2 × Sharpe) × sample-size factor × duration factor × evidence weight. Evidence labels here are illustrative.</p>
      </Card>
    </div>
  );
}
