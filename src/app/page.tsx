import Link from "next/link";
import { Badge, Card, Notice, PageHeader, Stat, fmt } from "@/components/ui";
import { EquityChart } from "@/components/equity-chart";
import { runBacktest } from "@/lib/backtest/engine";
import { defaultParams, maCrossover } from "@/lib/backtest/strategies";
import { INTEGRATIONS } from "@/lib/brokers/capabilities";
import { syntheticSeries } from "@/lib/market/data";
import { formatInZone } from "@/lib/news/calendar";
import { sampleEvents } from "@/lib/news/sample-events";

const MODULES = [
  { href: "/strategy-lab", name: "Strategy Lab", desc: "Strategies, backtesting, optimisation, walk-forward", status: "live" },
  { href: "/robots", name: "Robots & Risk", desc: "Deployment lifecycle, risk engine, emergency stop", status: "live" },
  { href: "/brokers", name: "Broker Connectivity", desc: "Paper broker live; MT5 via bridge EA", status: "partial" },
  { href: "/news", name: "News Intelligence", desc: "Economic calendar, news-aware filters", status: "partial" },
  { href: "/copy-trading", name: "Copy Trading", desc: "Follower-side sizing and limits", status: "partial" },
  { href: "/quantum", name: "Quantum Lab", desc: "QUBO portfolio selection with classical benchmarks", status: "live" },
  { href: "/community", name: "Community", desc: "Forum, groups, moderation", status: "planned" },
  { href: "/marketplace", name: "Marketplace", desc: "Free and paid tools, licensing", status: "planned" },
] as const;

const STATUS_COLOR = { live: "green", partial: "blue", planned: "amber" } as const;

export default function Dashboard() {
  const bars = syntheticSeries({ bars: 2000, seed: 11 });
  const bt = runBacktest(bars, maCrossover, defaultParams(maCrossover), { initialCapital: 10_000 });
  const events = sampleEvents()
    .filter((e) => e.impact === "high")
    .slice(0, 5);
  const m = bt.metrics;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" sub="One place for your strategies, connected accounts, robots, news and research." />

      <Notice>
        Demo data: the figures below come from a synthetic price series and the QuantForge paper broker. Connect a market-data feed and a broker to see your own.
      </Notice>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Sample strategy — MA crossover (synthetic EURUSD, H1)" className="lg:col-span-2" right={<Badge color="gray">Backtested</Badge>}>
          <EquityChart points={bt.equity} />
          <div className="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-6">
            <Stat label="Net return" value={fmt.pct(m.returnPct)} tone={m.returnPct >= 0 ? "good" : "bad"} />
            <Stat label="Max drawdown" value={fmt.pct(m.maxDrawdownPct)} tone="warn" />
            <Stat label="Trades" value={m.trades} />
            <Stat label="Win rate" value={fmt.pct(m.winRate)} />
            <Stat label="Profit factor" value={fmt.num(m.profitFactor)} />
            <Stat label="Sharpe (sample)" value={fmt.num(m.sharpe)} />
          </div>
        </Card>

        <Card title="Upcoming high-impact events" right={<Badge color="amber">Sample feed</Badge>}>
          <ul className="space-y-2 text-sm">
            {events.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-2">
                <div>
                  <div>{e.title}</div>
                  <div className="text-xs text-muted">{formatInZone(e.time, "UTC")} UTC</div>
                </div>
                <Badge color="red">{e.currency}</Badge>
              </li>
            ))}
          </ul>
          <Link href="/news" className="mt-3 block text-xs text-accent-2">Open calendar →</Link>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Connected accounts">
          <div className="text-sm text-muted">No broker accounts connected yet.</div>
          <Link href="/brokers" className="mt-2 inline-block text-xs text-accent-2">Connect a broker →</Link>
          <div className="mt-4 space-y-1 text-xs">
            {INTEGRATIONS.map((i) => (
              <div key={i.id} className="flex justify-between">
                <span>{i.name}</span>
                <Badge color={i.status === "implemented" ? "green" : i.status === "bridge-required" ? "blue" : "amber"}>{i.status}</Badge>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Active robots">
          <div className="text-sm text-muted">No robots running. Every robot starts in paper trading and needs your explicit authorisation before live execution.</div>
          <Link href="/robots" className="mt-2 inline-block text-xs text-accent-2">Manage robots →</Link>
        </Card>
        <Card title="Risk warnings">
          <ul className="space-y-1 text-sm text-muted list-disc pl-4">
            <li>Backtests on synthetic data say nothing about real markets.</li>
            <li>Sample strategy max drawdown: <span className="num text-warn">{fmt.pct(m.maxDrawdownPct)}</span>.</li>
            <li>No live execution is enabled on this workspace.</li>
          </ul>
        </Card>
      </div>

      <Card title="Platform modules">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MODULES.map((mod) => (
            <Link key={mod.href} href={mod.href} className="rounded-md border border-line bg-panel-2 p-3 hover:border-accent/50">
              <div className="flex items-center justify-between">
                <span className="font-medium">{mod.name}</span>
                <Badge color={STATUS_COLOR[mod.status]}>{mod.status}</Badge>
              </div>
              <div className="mt-1 text-xs text-muted">{mod.desc}</div>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
