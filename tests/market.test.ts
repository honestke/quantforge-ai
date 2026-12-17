import { describe, expect, it } from "vitest";
import { costPreset, runBacktest } from "../src/lib/backtest/engine";
import { defaultParams, maCrossover, type StrategyDefinition } from "../src/lib/backtest/strategies";
import { fetchBinanceKlines, parseKlines } from "../src/lib/market/binance";
import { syntheticSeries, type Bar } from "../src/lib/market/data";

const H = 3_600_000;

/** Fake Binance endpoint serving hourly candles ending at `last`. */
function fakeBinance(last: number, total: number) {
  const calls: string[] = [];
  const impl = (async (url: string) => {
    calls.push(url);
    const u = new URL(url);
    const limit = Number(u.searchParams.get("limit"));
    const end = Number(u.searchParams.get("endTime") ?? last);
    const first = last - (total - 1) * H;
    const rows = [];
    for (let t = Math.floor((end - first) / H) * H + first; t >= first && rows.length < limit; t -= H) {
      rows.unshift([t, "100", "101", "99", "100.5", "10", t + H - 1]);
    }
    return new Response(JSON.stringify(rows), { status: 200 });
  }) as typeof fetch;
  return { impl, calls };
}

describe("Binance market data", () => {
  it("parses klines into bars", () => {
    expect(parseKlines([[1000, "1.5", "2", "1", "1.75", "42"]])).toEqual([{ time: 1000, open: 1.5, high: 2, low: 1, close: 1.75, volume: 42 }]);
  });

  it("pages backwards, returns exactly N bars and drops the forming candle", async () => {
    const last = Date.UTC(2026, 11, 17, 10);
    const { impl, calls } = fakeBinance(last, 4000);
    const bars = await fetchBinanceKlines("BTCUSDT", "1h", 2500, impl, last + 30 * 60_000); // 10:00 candle still open
    expect(bars).toHaveLength(2500);
    expect(bars[bars.length - 1].time).toBe(last - H);
    for (let i = 1; i < bars.length; i++) expect(bars[i].time - bars[i - 1].time).toBe(H);
    expect(calls.length).toBe(3);
  });

  it("rejects symbols outside the allow-list", async () => {
    await expect(fetchBinanceKlines("EVILUSDT", "1h", 100)).rejects.toThrow(/Unsupported/);
  });
});

describe("crypto spot cost model", () => {
  const bars: Bar[] = syntheticSeries({ bars: 1500, seed: 4, startPrice: 40_000, volatility: 0.01 });
  const cfg = { ...costPreset("crypto-spot", 40_000), initialCapital: 10_000 };

  it("trades fractional sizes and never shorts", () => {
    const r = runBacktest(bars, maCrossover, defaultParams(maCrossover), cfg);
    expect(r.trades.length).toBeGreaterThan(0);
    expect(r.trades.every((t) => t.side === 1)).toBe(true);
    expect(r.trades.some((t) => !Number.isInteger(t.units))).toBe(true);
  });

  it("never buys more than the cash allows (no leverage)", () => {
    const r = runBacktest(bars, maCrossover, defaultParams(maCrossover), { ...cfg, riskPerTrade: 0.5 });
    let equity = 10_000;
    for (const t of r.trades) {
      expect(t.units * t.entryPrice).toBeLessThanOrEqual(equity * 1.0001);
      equity += t.pnl - t.units * t.entryPrice * 0.001;
    }
  });

  it("charges the percentage fee on both sides", () => {
    const flat: Bar[] = Array.from({ length: 6 }, (_, i) => ({ time: i, open: 100, high: 100, low: 100, close: 100, volume: 1 }));
    const s: StrategyDefinition = { id: "t", name: "t", description: "", params: [], signals: (b) => b.map((_, i) => (i === 1 ? 1 : i === 3 ? 0 : null)) };
    const r = runBacktest(flat, s, {}, { initialCapital: 1000, spread: 0, slippage: 0, commissionPerUnit: 0, feeRate: 0.001, unitStep: 0.01, maxLeverage: 1, riskPerTrade: 1 });
    const t = r.trades[0];
    // Bought ~9.99 units at 100 and sold at 100: loss is exactly the two fees.
    expect(r.metrics.netProfit).toBeCloseTo(-(t.units * 100 * 0.001 * 2), 8);
  });
});
