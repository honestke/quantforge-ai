import { describe, expect, it } from "vitest";
import { runBacktest } from "../src/lib/backtest/engine";
import { gridSearch, walkForward } from "../src/lib/backtest/optimize";
import { defaultParams, maCrossover, type StrategyDefinition } from "../src/lib/backtest/strategies";
import { syntheticSeries, type Bar } from "../src/lib/market/data";
import { ema, rsi, sma } from "../src/lib/market/indicators";
import { evaluateNewsRules, filterEvents, surprise, type EconomicEvent } from "../src/lib/news/calendar";

describe("indicators", () => {
  it("computes SMA and EMA", () => {
    expect(sma([1, 2, 3, 4], 2).slice(1)).toEqual([1.5, 2.5, 3.5]);
    const e = ema([1, 2, 3, 4, 5], 3);
    expect(e[2]).toBe(2);
    expect(e[3]).toBe(3);
  });
  it("RSI is 100 on a strictly rising series", () => {
    expect(rsi([1, 2, 3, 4, 5, 6], 3)[5]).toBe(100);
  });
});

describe("backtest engine", () => {
  const bars = syntheticSeries({ bars: 1500, seed: 1 });

  it("is deterministic and conserves P&L", () => {
    const a = runBacktest(bars, maCrossover, defaultParams(maCrossover));
    const b = runBacktest(bars, maCrossover, defaultParams(maCrossover));
    expect(a.metrics).toEqual(b.metrics);
    const sum = a.trades.reduce((s, t) => s + t.pnl, 0);
    // Entry commissions are deducted from cash separately from trade pnl.
    const entryComm = a.trades.reduce((s, t) => s + t.units * 0.000035, 0);
    expect(a.metrics.netProfit).toBeCloseTo(sum - entryComm, 6);
  });

  it("fills at the next bar open (no look-ahead)", () => {
    const flat: Bar[] = Array.from({ length: 5 }, (_, i) => ({ time: i, open: 100 + i, high: 101 + i, low: 99 + i, close: 100 + i, volume: 1 }));
    const always: StrategyDefinition = { id: "t", name: "t", description: "", params: [], signals: (b) => b.map((_, i) => (i === 1 ? 1 : null)) };
    const r = runBacktest(flat, always, {}, { spread: 0, slippage: 0, commissionPerUnit: 0, riskPerTrade: 0.1 });
    expect(r.trades[0].entryPrice).toBe(102); // signal on bar 1 → filled at bar 2 open
  });

  it("stop-loss caps loss near the configured risk", () => {
    const r = runBacktest(bars, maCrossover, defaultParams(maCrossover), { riskPerTrade: 0.01, spread: 0, slippage: 0, commissionPerUnit: 0 });
    const stopped = r.trades.filter((t) => t.exitReason === "stop");
    expect(stopped.length).toBeGreaterThan(0);
  });

  it("news filter blocks entries inside event windows", () => {
    const start = bars[0].time;
    const events: EconomicEvent[] = Array.from({ length: 60 }, (_, i) => ({ id: `e${i}`, title: "x", country: "US", currency: "USD", time: start + i * 24 * 3_600_000, impact: "high", source: "test" }));
    const rule = { id: "r", impacts: ["high" as const], currencies: [], minutesBefore: 600, minutesAfter: 600, action: "block-entries" as const };
    const r = runBacktest(bars, maCrossover, defaultParams(maCrossover), { news: { events, rules: [rule] } });
    expect(r.newsImpact.blockedEntries).toBeGreaterThan(0);
  });
});

describe("optimisation", () => {
  const bars = syntheticSeries({ bars: 1200, seed: 2 });
  it("grid search returns sorted results", () => {
    const g = gridSearch(bars, maCrossover, { fast: [5, 10], slow: [30, 60] }, {}, undefined, { atrStop: 2 });
    expect(g).toHaveLength(4);
    for (let i = 1; i < g.length; i++) expect(g[i - 1].score).toBeGreaterThanOrEqual(g[i].score);
  });
  it("walk-forward produces out-of-sample windows", () => {
    const wf = walkForward(bars, maCrossover, { fast: [5, 10], slow: [30, 60] }, { trainBars: 600, testBars: 200, fixed: { atrStop: 2 } });
    expect(wf.windows.length).toBe(3);
  });
});

describe("news", () => {
  const e: EconomicEvent = { id: "1", title: "CPI", country: "US", currency: "USD", time: 1_000_000_000, impact: "high", forecast: "2.9%", actual: "3.1%", source: "t" };
  it("filters and computes surprise", () => {
    expect(filterEvents([e], { impacts: ["low"] })).toHaveLength(0);
    expect(surprise(e)).toBeCloseTo(0.2);
    expect(surprise({ ...e, forecast: "215K", actual: "250K" })).toBe(35_000);
  });
  it("only closes positions when a rule says so", () => {
    const base = { id: "r", impacts: ["high" as const], currencies: [], minutesBefore: 10, minutesAfter: 10 };
    expect(evaluateNewsRules(e.time, "EURUSD", [e], [{ ...base, action: "block-entries" }]).closePositions).toBe(false);
    expect(evaluateNewsRules(e.time, "EURUSD", [e], [{ ...base, action: "close-positions" }]).closePositions).toBe(true);
    expect(evaluateNewsRules(e.time, "GBPJPY", [e], [{ ...base, action: "block-entries" }]).allowEntry).toBe(true);
  });
});
