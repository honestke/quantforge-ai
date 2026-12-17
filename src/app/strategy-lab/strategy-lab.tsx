"use client";

import { useMemo, useState } from "react";
import { Badge, Card, Notice, Stat, fmt } from "@/components/ui";
import { EquityChart } from "@/components/equity-chart";
import { Table } from "@/components/table";
import { runBacktest } from "@/lib/backtest/engine";
import { gridSearch, walkForward } from "@/lib/backtest/optimize";
import { STRATEGIES, defaultParams, getStrategy } from "@/lib/backtest/strategies";
import { syntheticSeries } from "@/lib/market/data";
import type { NewsRule } from "@/lib/news/calendar";
import { sampleEvents } from "@/lib/news/sample-events";

const NEWS_RULE: NewsRule = { id: "avoid-high", impacts: ["high"], currencies: [], minutesBefore: 120, minutesAfter: 120, action: "block-entries" };

export function StrategyLab() {
  const [strategyId, setStrategyId] = useState(STRATEGIES[0].id);
  const strategy = getStrategy(strategyId);
  const [params, setParams] = useState<Record<string, number>>(defaultParams(strategy));
  const [seed, setSeed] = useState(11);
  const [risk, setRisk] = useState(1);
  const [tpR, setTpR] = useState(0);
  const [newsFilter, setNewsFilter] = useState(false);
  const [opt, setOpt] = useState<ReturnType<typeof gridSearch> | null>(null);
  const [wf, setWf] = useState<ReturnType<typeof walkForward> | null>(null);

  // Sample events start 2026-12-14; place the synthetic series around them so the filter has something to act on.
  const bars = useMemo(() => syntheticSeries({ bars: 2000, seed, start: Date.UTC(2026, 9, 1) }), [seed]);
  const config = useMemo(
    () => ({
      riskPerTrade: risk / 100,
      takeProfitR: tpR || undefined,
      news: newsFilter ? { events: sampleEvents(), rules: [NEWS_RULE] } : undefined,
    }),
    [risk, tpR, newsFilter],
  );
  const result = useMemo(() => runBacktest(bars, strategy, params, config), [bars, strategy, params, config]);
  const m = result.metrics;

  const selectStrategy = (id: string) => {
    setStrategyId(id);
    setParams(defaultParams(getStrategy(id)));
    setOpt(null);
    setWf(null);
  };

  const ranges = () =>
    Object.fromEntries(
      strategy.params
        .filter((p) => p.key !== "atrStop")
        .map((p) => {
          const vals: number[] = [];
          const step = Math.max(p.step, (p.max - p.min) / 6);
          for (let v = p.min; v <= p.max + 1e-9; v += step) vals.push(Math.round(v / p.step) * p.step);
          return [p.key, [...new Set(vals)]];
        }),
    );

  return (
    <div className="space-y-4">
      <Notice>Synthetic data (seeded random walk). Results are hypothetical and only demonstrate the engine. Connect a licensed data feed for real research.</Notice>
      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card title="Configuration">
          <label className="block text-xs text-muted mb-1">Strategy</label>
          <select className="w-full mb-1" value={strategyId} onChange={(e) => selectStrategy(e.target.value)}>
            {STRATEGIES.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
          <p className="text-xs text-muted mb-4">{strategy.description}</p>

          {strategy.params.map((p) => (
            <div key={p.key} className="mb-3">
              <div className="flex justify-between text-xs"><span className="text-muted">{p.label}</span><span className="num">{params[p.key]}</span></div>
              <input type="range" className="w-full p-0" min={p.min} max={p.max} step={p.step} value={params[p.key]}
                onChange={(e) => setParams({ ...params, [p.key]: Number(e.target.value) })} />
            </div>
          ))}
          <hr className="border-line my-3" />
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="text-muted">Risk / trade %<input type="number" step={0.25} min={0.1} max={5} className="w-full mt-1" value={risk} onChange={(e) => setRisk(Number(e.target.value))} /></label>
            <label className="text-muted">Take-profit (R)<input type="number" step={0.5} min={0} max={10} className="w-full mt-1" value={tpR} onChange={(e) => setTpR(Number(e.target.value))} /></label>
            <label className="text-muted">Data seed<input type="number" className="w-full mt-1" value={seed} onChange={(e) => setSeed(Number(e.target.value))} /></label>
          </div>
          <label className="mt-3 flex items-center gap-2 text-xs">
            <input type="checkbox" checked={newsFilter} onChange={(e) => setNewsFilter(e.target.checked)} />
            Block entries 2 h either side of high-impact news (sample calendar)
          </label>
          <div className="mt-4 flex gap-2">
            <button className="flex-1 rounded-md bg-accent/20 border border-accent/40 px-2 py-1.5 text-xs text-accent" onClick={() => setOpt(gridSearch(bars, strategy, ranges(), config, undefined, params).slice(0, 8))}>
              Optimise
            </button>
            <button className="flex-1 rounded-md bg-accent-2/20 border border-accent-2/40 px-2 py-1.5 text-xs text-accent-2" onClick={() => setWf(walkForward(bars, strategy, ranges(), { trainBars: 600, testBars: 200, config, fixed: params }))}>
              Walk-forward
            </button>
          </div>
        </Card>

        <div className="space-y-4">
          <Card title="Equity" right={<Badge>Backtested · synthetic</Badge>}>
            <EquityChart points={result.equity} height={260} />
            <div className="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-5 xl:grid-cols-9">
              <Stat label="Net profit" value={fmt.money(m.netProfit)} tone={m.netProfit >= 0 ? "good" : "bad"} />
              <Stat label="Return" value={fmt.pct(m.returnPct)} tone={m.returnPct >= 0 ? "good" : "bad"} />
              <Stat label="Max DD" value={fmt.pct(m.maxDrawdownPct)} tone="warn" />
              <Stat label="Trades" value={m.trades} />
              <Stat label="Win rate" value={fmt.pct(m.winRate)} />
              <Stat label="Profit factor" value={fmt.num(m.profitFactor)} />
              <Stat label="Avg trade" value={fmt.money(m.avgTrade)} />
              <Stat label="Sharpe" value={fmt.num(m.sharpe)} />
              <Stat label="Exposure" value={fmt.pct(m.exposurePct)} />
            </div>
            {newsFilter && (
              <p className="mt-3 text-xs text-muted">
                News filter: {result.newsImpact.blockedEntries} entries blocked, {result.newsImpact.reducedEntries} reduced, {result.newsImpact.newsExits} news exits.
                Toggle it off to compare. Blocking news windows does not guarantee better results.
              </p>
            )}
          </Card>

          {opt && (
            <Card title="Optimisation (ranked by return ÷ drawdown, min 10 trades)">
              <Table head={["Params", "Return", "Max DD", "Trades", "PF", "Score"]}
                rows={opt.map((o) => [JSON.stringify(o.params), fmt.pct(o.metrics.returnPct), fmt.pct(o.metrics.maxDrawdownPct), o.metrics.trades, fmt.num(o.metrics.profitFactor), fmt.num(o.score)])} />
              <p className="mt-2 text-xs text-muted">In-sample results overstate future performance. Use walk-forward to check robustness.</p>
            </Card>
          )}
          {wf && (
            <Card title={`Walk-forward (600-bar train / 200-bar test) · efficiency ${fmt.num(wf.efficiency)}`}>
              <Table head={["Window", "Chosen params", "In-sample", "Out-of-sample", "OOS trades"]}
                rows={wf.windows.map((w, i) => [i + 1, JSON.stringify(w.best), fmt.pct(w.inSample.returnPct), fmt.pct(w.outOfSample.returnPct), w.outOfSample.trades])} />
            </Card>
          )}

          <Card title={`Trades (${result.trades.length})`}>
            <Table head={["#", "Side", "Entry", "Exit", "Units", "P&L", "Exit reason"]}
              rows={result.trades.slice(-25).reverse().map((t, i) => [result.trades.length - i, t.side === 1 ? "Long" : "Short", t.entryPrice.toFixed(5), t.exitPrice.toFixed(5), t.units.toLocaleString(), fmt.money(t.pnl), t.exitReason])} />
            {result.trades.length > 25 && <p className="mt-2 text-xs text-muted">Showing the latest 25.</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
