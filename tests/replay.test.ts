import { describe, expect, it } from "vitest";
import type { Bar } from "../src/lib/market/data";
import {
  ReplayError,
  closePosition,
  equity,
  journalStats,
  newSession,
  placeOrder,
  step,
  unitsForRisk,
  type ClosedTrade,
} from "../src/lib/replay/session";

const H = 3_600_000;
const bar = (i: number, o: number, h: number, l: number, c: number): Bar => ({ time: Date.UTC(2026, 0, 5) + i * H, open: o, high: h, low: l, close: c, volume: 1 });
const free = { startingBalance: 10_000, feeRate: 0, spreadRate: 0 };

describe("replay session", () => {
  const bars = [bar(0, 100, 101, 99, 100), bar(1, 100, 103, 99.5, 102), bar(2, 102, 106, 101, 105), bar(3, 105, 105, 95, 96)];

  it("fills market orders at the revealed close and never looks ahead", () => {
    let s = newSession("X", "1h", 0, free);
    s = placeOrder(s, bars, { side: 1, units: 10 });
    expect(s.positions[0].entryPrice).toBe(100);
    s = step(s, bars);
    expect(s.cursor).toBe(1);
    expect(equity(s, bars)).toBe(10_020);
  });

  it("closes at the target inside a later bar", () => {
    let s = placeOrder(newSession("X", "1h", 0, free), bars, { side: 1, units: 10, stop: 98, target: 104 });
    s = step(step(s, bars), bars);
    expect(s.positions).toHaveLength(0);
    expect(s.trades[0]).toMatchObject({ reason: "target", exitPrice: 104, pnl: 40, r: 2 });
  });

  it("assumes the stop fills first when one bar hits both", () => {
    const wide = [bar(0, 100, 100, 100, 100), bar(1, 100, 110, 90, 100)];
    let s = placeOrder(newSession("X", "1h", 0, free), wide, { side: 1, units: 1, stop: 95, target: 105 });
    s = step(s, wide);
    expect(s.trades[0].reason).toBe("stop");
    expect(s.trades[0].pnl).toBe(-5);
  });

  it("fills at the open when a bar gaps through the stop", () => {
    let s = placeOrder(newSession("X", "1h", 2, free), bars, { side: 1, units: 1, stop: 104 });
    s = step(s, bars);
    expect(s.trades[0].exitPrice).toBe(104); // opens above the stop, so it fills at the stop
    const gap = [bar(0, 100, 100, 100, 100), bar(1, 90, 92, 89, 91)];
    let g = placeOrder(newSession("X", "1h", 0, free), gap, { side: 1, units: 1, stop: 95 });
    g = step(g, gap);
    expect(g.trades[0].exitPrice).toBe(90);
  });

  it("handles shorts, fees and spread", () => {
    let s = newSession("X", "1h", 2, { startingBalance: 10_000, feeRate: 0.001, spreadRate: 0.002 });
    s = placeOrder(s, bars, { side: -1, units: 10 });
    expect(s.positions[0].entryPrice).toBeCloseTo(105 * 0.999, 10);
    s = closePosition(step(s, bars), bars, s.positions[0].id);
    const t = s.trades[0];
    expect(t.exitPrice).toBeCloseTo(96 * 1.001, 10);
    expect(t.pnl).toBeCloseTo((t.entryPrice - t.exitPrice) * 10 - t.fees, 8);
    expect(s.balance).toBeCloseTo(10_000 + t.pnl, 8);
  });

  it("rejects stops and targets on the wrong side", () => {
    const s = newSession("X", "1h", 0, free);
    expect(() => placeOrder(s, bars, { side: 1, units: 1, stop: 101 })).toThrow(ReplayError);
    expect(() => placeOrder(s, bars, { side: -1, units: 1, target: 101 })).toThrow(ReplayError);
    expect(() => placeOrder(s, bars, { side: 1, units: 0 })).toThrow(ReplayError);
  });

  it("sizes by risk", () => {
    expect(unitsForRisk(10_000, 1, 100, 98)).toBe(50);
  });

  it("risk sizing includes spread and fees, so a stop-out loses the chosen risk", () => {
    const settings = { startingBalance: 10_000, feeRate: 0.0005, spreadRate: 0.0002 };
    const flat = [bar(0, 100, 100, 100, 100), bar(1, 100, 100, 97, 98)];
    const units = unitsForRisk(10_000, 1, 100 * 1.0001, 99, settings.feeRate);
    let s = placeOrder(newSession("X", "1h", 0, settings), flat, { side: 1, units, stop: 99 });
    s = step(s, flat);
    expect(s.trades[0].pnl).toBeCloseTo(-100, 6);
  });
});

describe("journal stats", () => {
  const t = (pnl: number, hour: number, r: number | null = null): ClosedTrade => ({
    id: String(pnl), side: 1, units: 1, entryTime: Date.UTC(2026, 0, 5, hour), entryPrice: 1, exitTime: Date.UTC(2026, 0, 5, hour + 1), exitPrice: 1,
    reason: "manual", fees: 0, pnl, r, notes: "", tags: [],
  });

  it("computes win rate, profit factor, drawdown and streaks", () => {
    const s = journalStats([t(100, 8, 2), t(-50, 9, -1), t(-50, 10, -1), t(200, 11, 4)], 1000);
    expect(s).toMatchObject({ trades: 4, wins: 2, winRate: 50, netPnl: 200, profitFactor: 3, maxDrawdown: 100, longestLosingStreak: 2, avgR: 1 });
    expect(s.byWeekday[1]).toEqual({ day: "Mon", trades: 4, pnl: 200 });
    expect(s.byHour[8].pnl).toBe(100);
  });
});
