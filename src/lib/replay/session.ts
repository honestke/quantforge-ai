import type { Bar } from "../market/data";

/**
 * Chart replay with a paper account. Pure and deterministic: the UI holds a
 * ReplayState and calls these functions. Prices only come from bars that have
 * already been revealed, so the trader can never see the future.
 */

export type Side = 1 | -1;

export interface ReplaySettings {
  startingBalance: number;
  /** Fee as a fraction of traded value, charged on entry and exit. */
  feeRate: number;
  /** Spread as a fraction of price (paid half on entry, half on exit). */
  spreadRate: number;
}

export const DEFAULT_SETTINGS: ReplaySettings = { startingBalance: 10_000, feeRate: 0.0005, spreadRate: 0.0002 };

export interface Position {
  id: string;
  side: Side;
  units: number;
  entryTime: number;
  entryPrice: number;
  stop?: number;
  target?: number;
  /** Stop distance at entry, for R multiples. */
  initialRisk?: number;
  entryFee: number;
}

export type ExitReason = "manual" | "stop" | "target" | "session-end";

export interface ClosedTrade extends Omit<Position, "entryFee"> {
  exitTime: number;
  exitPrice: number;
  reason: ExitReason;
  fees: number;
  /** Net of fees. */
  pnl: number;
  r: number | null;
  notes: string;
  tags: string[];
}

export interface ReplayState {
  symbol: string;
  interval: string;
  settings: ReplaySettings;
  /** Index of the last revealed bar. */
  cursor: number;
  balance: number;
  positions: Position[];
  trades: ClosedTrade[];
  nextId: number;
}

export class ReplayError extends Error {}

export function newSession(symbol: string, interval: string, cursor: number, settings: ReplaySettings = DEFAULT_SETTINGS): ReplayState {
  return { symbol, interval, settings, cursor, balance: settings.startingBalance, positions: [], trades: [], nextId: 1 };
}

export const fillPrice = (mid: number, side: Side, spreadRate: number) => mid * (1 + (side * spreadRate) / 2);

export interface OrderRequest {
  side: Side;
  units: number;
  stop?: number;
  target?: number;
}

function validateLevels(side: Side, price: number, stop?: number, target?: number) {
  if (stop !== undefined && (side === 1 ? stop >= price : stop <= price)) throw new ReplayError(side === 1 ? "Stop-loss must be below the entry for a buy" : "Stop-loss must be above the entry for a sell");
  if (target !== undefined && (side === 1 ? target <= price : target >= price)) throw new ReplayError(side === 1 ? "Take-profit must be above the entry for a buy" : "Take-profit must be below the entry for a sell");
}

/** Market order, filled at the close of the current (last revealed) bar plus half the spread. */
export function placeOrder(s: ReplayState, bars: Bar[], o: OrderRequest): ReplayState {
  if (!(o.units > 0) || !Number.isFinite(o.units)) throw new ReplayError("Size must be greater than zero");
  const bar = bars[s.cursor];
  if (!bar) throw new ReplayError("No price yet");
  const price = fillPrice(bar.close, o.side, s.settings.spreadRate);
  validateLevels(o.side, price, o.stop, o.target);
  const fee = price * o.units * s.settings.feeRate;
  if (fee >= equity(s, bars)) throw new ReplayError("Not enough equity");
  const pos: Position = {
    id: `T${s.nextId}`,
    side: o.side,
    units: o.units,
    entryTime: bar.time,
    entryPrice: price,
    stop: o.stop,
    target: o.target,
    initialRisk: o.stop !== undefined ? Math.abs(price - o.stop) : undefined,
    entryFee: fee,
  };
  return { ...s, balance: s.balance - fee, positions: [...s.positions, pos], nextId: s.nextId + 1 };
}

export function modifyPosition(s: ReplayState, bars: Bar[], id: string, levels: { stop?: number | null; target?: number | null }): ReplayState {
  const pos = s.positions.find((p) => p.id === id);
  if (!pos) throw new ReplayError("Position not found");
  const next = { ...pos };
  if (levels.stop !== undefined) next.stop = levels.stop ?? undefined;
  if (levels.target !== undefined) next.target = levels.target ?? undefined;
  validateLevels(pos.side, bars[s.cursor].close, next.stop, next.target);
  return { ...s, positions: s.positions.map((p) => (p.id === id ? next : p)) };
}

function closeAt(s: ReplayState, pos: Position, mid: number, time: number, reason: ExitReason, exact = false): ReplayState {
  const exitPrice = exact ? mid : fillPrice(mid, (-pos.side) as Side, s.settings.spreadRate);
  const exitFee = exitPrice * pos.units * s.settings.feeRate;
  const gross = (exitPrice - pos.entryPrice) * pos.side * pos.units;
  const pnl = gross - pos.entryFee - exitFee;
  const trade: ClosedTrade = {
    id: pos.id,
    side: pos.side,
    units: pos.units,
    entryTime: pos.entryTime,
    entryPrice: pos.entryPrice,
    stop: pos.stop,
    target: pos.target,
    initialRisk: pos.initialRisk,
    exitTime: time,
    exitPrice,
    reason,
    fees: pos.entryFee + exitFee,
    pnl,
    r: pos.initialRisk ? pnl / (pos.initialRisk * pos.units) : null,
    notes: "",
    tags: [],
  };
  return {
    ...s,
    balance: s.balance + gross - exitFee,
    positions: s.positions.filter((p) => p.id !== pos.id),
    trades: [...s.trades, trade],
  };
}

export function closePosition(s: ReplayState, bars: Bar[], id: string): ReplayState {
  const pos = s.positions.find((p) => p.id === id);
  if (!pos) throw new ReplayError("Position not found");
  const bar = bars[s.cursor];
  return closeAt(s, pos, bar.close, bar.time, "manual");
}

/**
 * Reveal the next bar and settle stops and targets inside it. If one bar
 * touches both, the stop is assumed to fill first (the conservative case).
 * A bar that gaps through a level fills at its open.
 */
export function step(s: ReplayState, bars: Bar[]): ReplayState {
  if (s.cursor >= bars.length - 1) return s;
  const cursor = s.cursor + 1;
  const bar = bars[cursor];
  let next: ReplayState = { ...s, cursor };
  for (const pos of s.positions) {
    const long = pos.side === 1;
    const stopHit = pos.stop !== undefined && (long ? bar.low <= pos.stop : bar.high >= pos.stop);
    const targetHit = pos.target !== undefined && (long ? bar.high >= pos.target : bar.low <= pos.target);
    if (stopHit) {
      const gapped = long ? bar.open <= pos.stop! : bar.open >= pos.stop!;
      next = closeAt(next, pos, gapped ? bar.open : pos.stop!, bar.time, "stop", !gapped);
    } else if (targetHit) {
      const gapped = long ? bar.open >= pos.target! : bar.open <= pos.target!;
      next = closeAt(next, pos, gapped ? bar.open : pos.target!, bar.time, "target", !gapped);
    }
  }
  return next;
}

export function unrealized(s: ReplayState, bars: Bar[]): number {
  const mid = bars[s.cursor]?.close ?? 0;
  return s.positions.reduce((sum, p) => sum + (fillPrice(mid, (-p.side) as Side, s.settings.spreadRate) - p.entryPrice) * p.side * p.units, 0);
}

export function equity(s: ReplayState, bars: Bar[]): number {
  return s.balance + unrealized(s, bars);
}

/**
 * Units so that hitting `stop` loses about `riskPct` of equity, including
 * entry and exit fees. `entry` should be the expected fill price (spread included).
 */
export function unitsForRisk(equityNow: number, riskPct: number, entry: number, stop: number, feeRate = 0): number {
  const perUnit = Math.abs(entry - stop) + feeRate * (entry + stop);
  if (!(perUnit > 0) || !(riskPct > 0)) return 0;
  return (equityNow * riskPct) / 100 / perUnit;
}

export function annotateTrade(s: ReplayState, id: string, patch: { notes?: string; tags?: string[] }): ReplayState {
  return { ...s, trades: s.trades.map((t) => (t.id === id ? { ...t, ...patch } : t)) };
}

// ---- Journal statistics -------------------------------------------------

export interface JournalStats {
  trades: number;
  wins: number;
  losses: number;
  winRate: number;
  netPnl: number;
  grossProfit: number;
  grossLoss: number;
  profitFactor: number | null;
  avgWin: number;
  avgLoss: number;
  expectancy: number;
  avgR: number | null;
  maxDrawdown: number;
  maxDrawdownPct: number;
  bestTrade: number;
  worstTrade: number;
  longestLosingStreak: number;
  byWeekday: { day: string; trades: number; pnl: number }[];
  byHour: { hour: number; trades: number; pnl: number }[];
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function journalStats(trades: ClosedTrade[], startingBalance: number): JournalStats {
  const sorted = [...trades].sort((a, b) => a.exitTime - b.exitTime);
  const wins = sorted.filter((t) => t.pnl > 0);
  const losses = sorted.filter((t) => t.pnl <= 0);
  const grossProfit = wins.reduce((a, t) => a + t.pnl, 0);
  const grossLoss = -losses.reduce((a, t) => a + t.pnl, 0);
  const rs = sorted.map((t) => t.r).filter((r): r is number => r !== null);
  let eq = startingBalance;
  let peak = startingBalance;
  let maxDd = 0;
  let maxDdPct = 0;
  let streak = 0;
  let longest = 0;
  for (const t of sorted) {
    eq += t.pnl;
    peak = Math.max(peak, eq);
    maxDd = Math.max(maxDd, peak - eq);
    maxDdPct = Math.max(maxDdPct, peak > 0 ? ((peak - eq) / peak) * 100 : 0);
    streak = t.pnl <= 0 ? streak + 1 : 0;
    longest = Math.max(longest, streak);
  }
  const byWeekday = DAYS.map((day) => ({ day, trades: 0, pnl: 0 }));
  const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, trades: 0, pnl: 0 }));
  for (const t of sorted) {
    const d = new Date(t.entryTime);
    byWeekday[d.getUTCDay()].trades++;
    byWeekday[d.getUTCDay()].pnl += t.pnl;
    byHour[d.getUTCHours()].trades++;
    byHour[d.getUTCHours()].pnl += t.pnl;
  }
  const n = sorted.length;
  return {
    trades: n,
    wins: wins.length,
    losses: losses.length,
    winRate: n ? (wins.length / n) * 100 : 0,
    netPnl: grossProfit - grossLoss,
    grossProfit,
    grossLoss,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : null,
    avgWin: wins.length ? grossProfit / wins.length : 0,
    avgLoss: losses.length ? -grossLoss / losses.length : 0,
    expectancy: n ? (grossProfit - grossLoss) / n : 0,
    avgR: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null,
    maxDrawdown: maxDd,
    maxDrawdownPct: maxDdPct,
    bestTrade: n ? Math.max(...sorted.map((t) => t.pnl)) : 0,
    worstTrade: n ? Math.min(...sorted.map((t) => t.pnl)) : 0,
    longestLosingStreak: longest,
    byWeekday,
    byHour,
  };
}
