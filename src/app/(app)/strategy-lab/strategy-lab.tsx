"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Badge, Card, Notice, Stat, fmt } from "@/components/ui";
import { CandleChart } from "@/components/candle-chart";
import { EquityChart } from "@/components/equity-chart";
import { Table } from "@/components/table";
import { costPreset, runBacktest } from "@/lib/backtest/engine";
import { gridSearch, walkForward } from "@/lib/backtest/optimize";
import { STRATEGIES, defaultParams, getStrategy } from "@/lib/backtest/strategies";
import { BINANCE_INTERVALS, BINANCE_SYMBOLS, type BinanceInterval } from "@/lib/market/binance";
import { syntheticSeries, type Bar } from "@/lib/market/data";
import type { NewsRule } from "@/lib/news/calendar";
import { sampleEvents } from "@/lib/news/sample-events";
import { SaveBacktest } from "./save-backtest";

const NEWS_RULE: NewsRule = { id: "avoid-high", impacts: ["high"], currencies: [], minutesBefore: 120, minutesAfter: 120, action: "block-entries" };
const OVERLAY_COLORS = ["#4c8dff", "#e0a43a"];

export type Source = "binance" | "synthetic";

export interface LabSetup {
  source: Source;
  symbol: string;
  interval: BinanceInterval;
  barCount: number;
  strategyId: string;
  params: Record<string, number>;
  risk: number;
  tpR: number;
}

const DEFAULT_SETUP: LabSetup = { source: "binance", symbol: "BTCUSDT", interval: "4h", barCount: 3000, strategyId: STRATEGIES[0].id, params: defaultParams(STRATEGIES[0]), risk: 1, tpR: 0 };

/** Reads a setup passed in the URL (from "Open in lab" on saved work). Invalid values fall back to defaults. */
function setupFromQuery(q: URLSearchParams): LabSetup {
  const s = { ...DEFAULT_SETUP };
  if (q.get("source") === "synthetic") s.source = "synthetic";
  const sym = q.get("symbol");
  if (sym && BINANCE_SYMBOLS.some((x) => x.symbol === sym)) s.symbol = sym;
  const iv = q.get("interval");
  if (iv && (BINANCE_INTERVALS as readonly string[]).includes(iv)) s.interval = iv as BinanceInterval;
  const bc = Number(q.get("bars"));
  if (bc >= 200 && bc <= 5000) s.barCount = bc;
  const sid = q.get("strategy");
  if (sid && STRATEGIES.some((x) => x.id === sid)) {
    s.strategyId = sid;
    s.params = defaultParams(getStrategy(sid));
    try {
      const p = JSON.parse(q.get("params") ?? "{}") as Record<string, unknown>;
      for (const spec of getStrategy(sid).params) {
        const v = Number(p[spec.key]);
        if (Number.isFinite(v) && v >= spec.min && v <= spec.max) s.params[spec.key] = v;
      }
    } catch {}
  }
  const r = Number(q.get("risk"));
  if (r > 0 && r <= 5) s.risk = r;
  const tp = Number(q.get("tpR"));
  if (tp >= 0 && tp <= 10) s.tpR = tp;
  return s;
}

export function StrategyLab() {
  const query = useSearchParams();
  const [setup, setSetup] = useState<LabSetup>(() => setupFromQuery(query));
  const [seed, setSeed] = useState(11);
  const [newsFilter, setNewsFilter] = useState(false);
  const [opt, setOpt] = useState<ReturnType<typeof gridSearch> | null>(null);
  const [wf, setWf] = useState<ReturnType<typeof walkForward> | null>(null);
  const [real, setReal] = useState<{ key: string; bars: Bar[]; fetchedAt: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { source, symbol, interval, barCount, strategyId, params, risk, tpR } = setup;
  const update = (patch: Partial<LabSetup>) => {
    setSetup((s) => ({ ...s, ...patch }));
    setOpt(null);
    setWf(null);
  };
  const strategy = getStrategy(strategyId);
  const realKey = `${symbol}|${interval}|${barCount}`;

  useEffect(() => {
    if (source !== "binance") return;
    const ctl = new AbortController();
    fetch(`/api/market/klines?symbol=${symbol}&interval=${interval}&bars=${barCount}`, { signal: ctl.signal })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
        setReal({ key: `${symbol}|${interval}|${barCount}`, bars: j.bars, fetchedAt: j.fetchedAt });
        setError(null);
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setError(e.message);
      });
    return () => ctl.abort();
  }, [source, symbol, interval, barCount]);

  const synthetic = useMemo(() => syntheticSeries({ bars: 2000, seed, start: Date.UTC(2026, 9, 1) }), [seed]);
  const bars = source === "synthetic" ? synthetic : real?.key === realKey ? real.bars : null;
  const loading = source === "binance" && !bars && !error;

  const config = useMemo(() => {
    if (!bars?.length) return null;
    const preset = source === "binance" ? costPreset("crypto-spot", bars[bars.length - 1].close) : costPreset("fx", bars[0].close);
    return {
      ...preset,
      symbol: source === "binance" ? symbol : "EURUSD",
      riskPerTrade: risk / 100,
      takeProfitR: tpR || undefined,
      news: newsFilter && source === "synthetic" ? { events: sampleEvents(), rules: [NEWS_RULE] } : undefined,
    };
  }, [bars, source, symbol, risk, tpR, newsFilter]);

  const result = useMemo(() => (bars && config ? runBacktest(bars, strategy, params, config) : null), [bars, strategy, params, config]);
  const overlays = useMemo(
    () => (bars && strategy.overlays ? strategy.overlays(bars, params).map((o, i) => ({ ...o, color: OVERLAY_COLORS[i % OVERLAY_COLORS.length] })) : []),
    [bars, strategy, params],
  );
  const buyHold = bars && bars.length > 1 ? (bars[bars.length - 1].close / bars[0].open - 1) * 100 : 0;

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

  const m = result?.metrics;
  const dataLabel = source === "binance" ? `${symbol} ${interval} · Binance` : "Synthetic";

  return (
    <div className="space-y-4">
      {source === "binance" ? (
        <Notice tone="blue">
          Real market data: {symbol} spot candles from Binance public market data. Costs: 0.1% fee per side, about 1 bp spread and 2 bp slippage, no leverage, long only (spot cannot short). Backtests are hypothetical and do not predict future results.
        </Notice>
      ) : (
        <Notice>Synthetic data (seeded random walk) with FX-style costs. Useful for testing the engine, not for research.</Notice>
      )}
      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card title="Configuration">
          <label className="block text-xs text-muted mb-1">Data</label>
          <select className="w-full mb-2" value={source} onChange={(e) => update({ source: e.target.value as Source })}>
            <option value="binance">Real: Binance public data</option>
            <option value="synthetic">Synthetic (demo)</option>
          </select>
          {source === "binance" && (
            <div className="grid grid-cols-2 gap-2 text-xs mb-3">
              <label className="col-span-2 text-muted">Market
                <select className="w-full mt-1" value={symbol} onChange={(e) => update({ symbol: e.target.value })}>
                  {BINANCE_SYMBOLS.map((s) => <option key={s.symbol} value={s.symbol}>{s.label}</option>)}
                </select>
              </label>
              <label className="text-muted">Timeframe
                <select className="w-full mt-1" value={interval} onChange={(e) => update({ interval: e.target.value as BinanceInterval })}>
                  {BINANCE_INTERVALS.map((i) => <option key={i}>{i}</option>)}
                </select>
              </label>
              <label className="text-muted">Bars
                <select className="w-full mt-1" value={barCount} onChange={(e) => update({ barCount: Number(e.target.value) })}>
                  {[1000, 2000, 3000, 5000].map((n) => <option key={n} value={n}>{n.toLocaleString()}</option>)}
                </select>
              </label>
            </div>
          )}

          <label className="block text-xs text-muted mb-1">Strategy</label>
          <select className="w-full mb-1" value={strategyId} onChange={(e) => update({ strategyId: e.target.value, params: defaultParams(getStrategy(e.target.value)) })}>
            {STRATEGIES.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <p className="text-xs text-muted mb-4">{strategy.description}</p>

          {strategy.params.map((p) => (
            <div key={p.key} className="mb-3">
              <div className="flex justify-between text-xs"><span className="text-muted">{p.label}</span><span className="num">{params[p.key]}</span></div>
              <input type="range" className="w-full p-0" min={p.min} max={p.max} step={p.step} value={params[p.key]}
                onChange={(e) => update({ params: { ...params, [p.key]: Number(e.target.value) } })} />
            </div>
          ))}
          <hr className="border-line my-3" />
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="text-muted">Risk / trade %<input type="number" step={0.25} min={0.1} max={5} className="w-full mt-1" value={risk} onChange={(e) => update({ risk: Number(e.target.value) })} /></label>
            <label className="text-muted">Take-profit (R)<input type="number" step={0.5} min={0} max={10} className="w-full mt-1" value={tpR} onChange={(e) => update({ tpR: Number(e.target.value) })} /></label>
            {source === "synthetic" && (
              <label className="text-muted">Data seed<input type="number" className="w-full mt-1" value={seed} onChange={(e) => setSeed(Number(e.target.value))} /></label>
            )}
          </div>
          <label className={`mt-3 flex items-center gap-2 text-xs ${source === "binance" ? "opacity-50" : ""}`}>
            <input type="checkbox" checked={newsFilter && source === "synthetic"} disabled={source === "binance"} onChange={(e) => setNewsFilter(e.target.checked)} />
            Block entries 2 h either side of high-impact news (sample calendar)
          </label>
          {source === "binance" && <p className="mt-1 text-[11px] text-muted">The news filter needs a licensed calendar feed for real data, so it is off for real markets.</p>}
          <div className="mt-4 flex gap-2">
            <button disabled={!bars} className="flex-1 rounded-md bg-accent/20 border border-accent/40 px-2 py-1.5 text-xs text-accent disabled:opacity-40" onClick={() => bars && config && setOpt(gridSearch(bars, strategy, ranges(), config, undefined, params).slice(0, 8))}>
              Optimise
            </button>
            <button disabled={!bars} className="flex-1 rounded-md bg-accent-2/20 border border-accent-2/40 px-2 py-1.5 text-xs text-accent-2 disabled:opacity-40" onClick={() => bars && config && setWf(walkForward(bars, strategy, ranges(), { trainBars: Math.floor(bars.length * 0.3), testBars: Math.floor(bars.length * 0.1), config, fixed: params }))}>
              Walk-forward
            </button>
          </div>
          {result && m && <SaveBacktest setup={setup} metrics={m} dataLabel={dataLabel} />}
        </Card>

        <div className="space-y-4">
          <Card title={`Price · ${dataLabel}`} right={source === "synthetic" ? <Badge color="amber">Synthetic</Badge> : bars ? <Badge color="green">Real data</Badge> : <Badge>Loading</Badge>}>
            {error && source === "binance" && <Notice>Could not load market data: {error}</Notice>}
            {loading && <div className="flex h-[360px] items-center justify-center text-sm text-muted">Loading {symbol} candles…</div>}
            {bars && result && <CandleChart bars={bars} trades={result.trades} overlays={overlays} />}
            {bars && (
              <p className="mt-2 text-[11px] text-muted num">
                {bars.length.toLocaleString()} bars · {new Date(bars[0].time).toISOString().slice(0, 10)} → {new Date(bars[bars.length - 1].time).toISOString().slice(0, 16).replace("T", " ")} UTC
                {source === "binance" && " · source: Binance public market data"}
              </p>
            )}
          </Card>

          {result && m && (
            <Card title="Equity" right={<Badge>Backtested</Badge>}>
              <EquityChart points={result.equity} height={200} />
              <div className="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-5 xl:grid-cols-10">
                <Stat label="Net profit" value={fmt.money(m.netProfit)} tone={m.netProfit >= 0 ? "good" : "bad"} />
                <Stat label="Return" value={fmt.pct(m.returnPct)} tone={m.returnPct >= 0 ? "good" : "bad"} />
                <Stat label="Buy & hold" value={fmt.pct(buyHold)} />
                <Stat label="Max DD" value={fmt.pct(m.maxDrawdownPct)} tone="warn" />
                <Stat label="Trades" value={m.trades} />
                <Stat label="Win rate" value={fmt.pct(m.winRate)} />
                <Stat label="Profit factor" value={fmt.num(m.profitFactor)} />
                <Stat label="Avg trade" value={fmt.money(m.avgTrade)} />
                <Stat label="Sharpe" value={fmt.num(m.sharpe)} />
                <Stat label="Exposure" value={fmt.pct(m.exposurePct)} />
              </div>
              {newsFilter && source === "synthetic" && (
                <p className="mt-3 text-xs text-muted">
                  News filter: {result.newsImpact.blockedEntries} entries blocked, {result.newsImpact.reducedEntries} reduced, {result.newsImpact.newsExits} news exits. Blocking news windows does not guarantee better results.
                </p>
              )}
            </Card>
          )}

          {opt && (
            <Card title="Optimisation (ranked by return ÷ drawdown, min 10 trades)">
              <Table head={["Params", "Return", "Max DD", "Trades", "PF", "Score"]}
                rows={opt.map((o) => [JSON.stringify(o.params), fmt.pct(o.metrics.returnPct), fmt.pct(o.metrics.maxDrawdownPct), o.metrics.trades, fmt.num(o.metrics.profitFactor), fmt.num(o.score)])} />
              <p className="mt-2 text-xs text-muted">In-sample results overstate future performance. Use walk-forward to check robustness.</p>
            </Card>
          )}
          {wf && (
            <Card title={`Walk-forward (30% train / 10% test windows) · efficiency ${fmt.num(wf.efficiency)}`}>
              <Table head={["Window", "Chosen params", "In-sample", "Out-of-sample", "OOS trades"]}
                rows={wf.windows.map((w, i) => [i + 1, JSON.stringify(w.best), fmt.pct(w.inSample.returnPct), fmt.pct(w.outOfSample.returnPct), w.outOfSample.trades])} />
            </Card>
          )}

          {result && (
            <Card title={`Trades (${result.trades.length})`}>
              <Table head={["#", "Side", "Entry time", "Entry", "Exit", "Size", "P&L", "Exit reason"]}
                rows={result.trades.slice(-25).reverse().map((t, i) => [
                  result.trades.length - i,
                  t.side === 1 ? "Long" : "Short",
                  new Date(t.entryTime).toISOString().slice(0, 16).replace("T", " "),
                  price(t.entryPrice),
                  price(t.exitPrice),
                  +t.units.toPrecision(6),
                  fmt.money(t.pnl),
                  t.exitReason,
                ])} />
              {result.trades.length > 25 && <p className="mt-2 text-xs text-muted">Showing the latest 25.</p>}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function price(p: number) {
  return p >= 100 ? p.toFixed(2) : p >= 1 ? p.toFixed(4) : p.toFixed(6);
}
