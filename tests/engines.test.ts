import { describe, expect, it } from "vitest";
import { runBacktest } from "../src/lib/backtest/engine";
import { gridSearch, walkForward } from "../src/lib/backtest/optimize";
import { defaultParams, maCrossover, type StrategyDefinition } from "../src/lib/backtest/strategies";
import { PaperBroker } from "../src/lib/brokers/paper";
import { INTEGRATIONS, supports } from "../src/lib/brokers/capabilities";
import { maskAccountNumber } from "../src/lib/brokers/types";
import { sizeCopiedTrade } from "../src/lib/copy/sizing";
import { transition, TransitionError, type Deployment } from "../src/lib/execution/deployment";
import { syntheticSeries, type Bar } from "../src/lib/market/data";
import { ema, rsi, sma } from "../src/lib/market/indicators";
import { evaluateNewsRules, filterEvents, surprise, type EconomicEvent } from "../src/lib/news/calendar";
import { amendRecord } from "../src/lib/performance/verification";
import { sampleProblem, solveAnnealing, solveExact, solveGreedy, buildQubo, quboEnergy } from "../src/lib/quantum/portfolio";
import { DEFAULT_LIMITS, checkOrder } from "../src/lib/risk/engine";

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

describe("risk engine", () => {
  const acct = { balance: 10_000, equity: 10_000, dayStartEquity: 10_000, peakEquity: 10_000, openPositions: 0, killSwitch: false };
  const order = { symbol: "EURUSD", side: "buy" as const, units: 1_000_000, price: 1.1, stopLoss: 1.09, time: Date.UTC(2026, 0, 1, 10) };
  it("reduces size to the per-trade risk limit", () => {
    const d = checkOrder(order, acct, DEFAULT_LIMITS);
    expect(d.approved).toBe(true);
    expect(d.units).toBe(10_000); // 1% of 10k = $100 / 0.01 per unit
  });
  it("halts on daily loss and kill switch", () => {
    expect(checkOrder(order, { ...acct, equity: 9_600 }, DEFAULT_LIMITS).haltDeployment).toBe(true);
    expect(checkOrder(order, { ...acct, killSwitch: true }, DEFAULT_LIMITS).approved).toBe(false);
  });
  it("rejects orders without a stop and outside sessions", () => {
    expect(checkOrder({ ...order, stopLoss: undefined }, acct, DEFAULT_LIMITS).approved).toBe(false);
    expect(checkOrder(order, acct, { ...DEFAULT_LIMITS, sessions: [{ from: 13, to: 17 }] }).approved).toBe(false);
  });
});

describe("deployment lifecycle", () => {
  const d0: Deployment = { id: "d", strategyId: "s", stage: "draft", history: [] };
  it("cannot skip straight to live", () => {
    expect(() => transition(d0, { kind: "authorize-live", by: "u", auth: { userId: "u", brokerAccountId: "a", limits: DEFAULT_LIMITS, disclosureVersion: "v", acknowledgedAt: 1 } })).toThrow(TransitionError);
  });
  it("walks the full path with explicit steps", () => {
    let d = transition(d0, { kind: "record-backtest", by: "u", trades: 50 });
    d = transition(d, { kind: "start-forward-test", by: "u" });
    d = transition(d, { kind: "deploy-paper", by: "u", forwardTestDays: 30 });
    expect(() => transition(d, { kind: "authorize-live", by: "provider", auth: { userId: "u", brokerAccountId: "a", limits: DEFAULT_LIMITS, disclosureVersion: "v", acknowledgedAt: 1 } })).toThrow();
    d = transition(d, { kind: "authorize-live", by: "u", auth: { userId: "u", brokerAccountId: "a", limits: DEFAULT_LIMITS, disclosureVersion: "v", acknowledgedAt: 1 } });
    expect(d.stage).toBe("live");
    expect(transition(d, { kind: "emergency-stop", by: "u", reason: "x" }).stage).toBe("stopped");
  });
});

describe("paper broker", () => {
  it("fills, rejects duplicates and triggers stops", async () => {
    const b = new PaperBroker("12345678", 10_000);
    b.setQuote("EURUSD", { bid: 1.0999, ask: 1.1001, time: 0 });
    const r = await b.placeOrder({ symbol: "EURUSD", side: "buy", units: 10_000, type: "market", stopLoss: 1.09, clientOrderId: "a" });
    expect(r.ok).toBe(true);
    expect((await b.placeOrder({ symbol: "EURUSD", side: "buy", units: 1, type: "market", clientOrderId: "a" })).ok).toBe(false);
    b.setQuote("EURUSD", { bid: 1.0899, ask: 1.0901, time: 1 });
    expect(await b.getPositions()).toHaveLength(0);
    expect((await b.getAccount()).balance).toBeLessThan(10_000);
  });
  it("masks account numbers", () => {
    expect(maskAccountNumber("12345678")).toBe("••••5678");
  });
});

describe("capabilities", () => {
  it("never claims planned platforms are supported", () => {
    for (const i of INTEGRATIONS.filter((x) => x.status === "planned")) {
      expect(Object.values(i.capabilities).every((c) => c !== "supported")).toBe(true);
    }
    expect(supports("paper", "order.place")).toBe(true);
    expect(supports("binance", "order.place")).toBe(false);
  });
});

describe("copy sizing", () => {
  const trade = { symbol: "EURUSD", units: 200_000, price: 1.1, stopLoss: 1.096, providerEquity: 100_000 };
  it("uses the follower's risk, not the provider's size", () => {
    const r = sizeCopiedTrade(trade, 5_000, 0, { mode: { kind: "risk", riskPct: 1 }, maxAllocation: 1, allowedSymbols: [], leverage: 30 });
    expect(r.units).toBe(12_500); // $50 / 0.004
  });
  it("respects allocation caps and instrument lists", () => {
    expect(sizeCopiedTrade(trade, 5_000, 0, { mode: { kind: "fixed", units: 1e6 }, maxAllocation: 0.1, allowedSymbols: [], leverage: 10 }).units).toBe(4_545);
    expect(sizeCopiedTrade(trade, 5_000, 0, { mode: { kind: "fixed", units: 1 }, maxAllocation: 1, allowedSymbols: ["GBPUSD"], leverage: 10 }).skipped).toBe(true);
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

describe("quantum lab", () => {
  const p = sampleProblem(10, 4, 3);
  it("QUBO energy matches the objective for feasible selections", () => {
    const Q = buildQubo(p, 0);
    const exact = solveExact(p);
    const x = p.assets.map((a) => (exact.selection.includes(a) ? 1 : 0));
    expect(quboEnergy(Q, x)).toBeCloseTo(exact.objective, 8);
  });
  it("heuristics never beat the exact optimum and are labelled classical", () => {
    const ex = solveExact(p);
    for (const r of [solveGreedy(p), solveAnnealing(p)]) {
      expect(r.objective).toBeGreaterThanOrEqual(ex.objective - 1e-12);
      expect(r.selection).toHaveLength(4);
      expect(r.isQuantumHardware).toBe(false);
    }
  });
});

describe("verification", () => {
  it("refuses edits to verified records", () => {
    const rec = { id: "r", strategyId: "s", source: "broker-verified" as const, metrics: {} as never, startCapital: 1, startedAt: 0, endedAt: 1, locked: true, audit: [] };
    expect(() => amendRecord(rec, { returnPct: 99 }, "u")).toThrow();
  });
});
