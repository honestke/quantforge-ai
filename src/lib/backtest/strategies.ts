import { closes, type Bar } from "../market/data";
import { atr, ema, rsi, sma } from "../market/indicators";

/** +1 = want long, -1 = want short, 0 = want flat, null = no opinion (hold). */
export type Signal = 1 | -1 | 0 | null;

export interface ParamSpec {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
}

export interface StrategyDefinition {
  id: string;
  name: string;
  description: string;
  params: ParamSpec[];
  /** Pre-compute signals for every bar. Signal at i is acted on at bar i+1's open (no look-ahead). */
  signals(bars: Bar[], params: Record<string, number>): Signal[];
  /** Rejects parameter combinations that make no sense (used by the optimiser). */
  isValid?(params: Record<string, number>): boolean;
  /** Indicator lines to draw on the price chart. */
  overlays?(bars: Bar[], params: Record<string, number>): { name: string; values: number[] }[];
  /** Optional per-bar stop distance in price units. */
  stopDistance?(bars: Bar[], params: Record<string, number>): number[];
}

export function defaultParams(s: StrategyDefinition): Record<string, number> {
  return Object.fromEntries(s.params.map((p) => [p.key, p.default]));
}

const atrStops = (bars: Bar[], p: Record<string, number>) => atr(bars, 14).map((a) => a * (p.atrStop ?? 2));

export const maCrossover: StrategyDefinition = {
  id: "ma-crossover",
  name: "Moving-average crossover",
  description: "Long when the fast EMA crosses above the slow SMA, short when it crosses below. ATR-based stop.",
  params: [
    { key: "fast", label: "Fast EMA", min: 3, max: 50, step: 1, default: 12 },
    { key: "slow", label: "Slow SMA", min: 10, max: 200, step: 5, default: 50 },
    { key: "atrStop", label: "Stop (× ATR)", min: 0.5, max: 6, step: 0.5, default: 2 },
  ],
  signals(bars, p) {
    const c = closes(bars);
    const f = ema(c, p.fast);
    const s = sma(c, p.slow);
    return c.map((_, i) => {
      if (i === 0 || [f[i], s[i], f[i - 1], s[i - 1]].some(Number.isNaN)) return null;
      if (f[i - 1] <= s[i - 1] && f[i] > s[i]) return 1;
      if (f[i - 1] >= s[i - 1] && f[i] < s[i]) return -1;
      return null;
    });
  },
  isValid: (p) => p.fast < p.slow,
  overlays: (bars, p) => [
    { name: "EMA " + p.fast, values: ema(closes(bars), p.fast) },
    { name: "SMA " + p.slow, values: sma(closes(bars), p.slow) },
  ],
  stopDistance: atrStops,
};

export const rsiReversion: StrategyDefinition = {
  id: "rsi-reversion",
  name: "RSI mean reversion",
  description: "Buys oversold and sells overbought RSI readings, exits when RSI returns to 50.",
  params: [
    { key: "period", label: "RSI period", min: 2, max: 30, step: 1, default: 14 },
    { key: "lower", label: "Oversold", min: 5, max: 45, step: 1, default: 30 },
    { key: "upper", label: "Overbought", min: 55, max: 95, step: 1, default: 70 },
    { key: "atrStop", label: "Stop (× ATR)", min: 0.5, max: 6, step: 0.5, default: 3 },
  ],
  signals(bars, p) {
    const r = rsi(closes(bars), p.period);
    let pos: Signal = 0;
    return r.map((v) => {
      if (Number.isNaN(v)) return null;
      if (v < p.lower) pos = 1;
      else if (v > p.upper) pos = -1;
      else if ((pos === 1 && v >= 50) || (pos === -1 && v <= 50)) pos = 0;
      return pos;
    });
  },
  isValid: (p) => p.lower < p.upper,
  stopDistance: atrStops,
};

export const breakout: StrategyDefinition = {
  id: "donchian-breakout",
  name: "Donchian breakout",
  description: "Trades breaks of the N-bar high/low channel; exits on the opposite M-bar channel.",
  params: [
    { key: "entry", label: "Entry channel", min: 5, max: 100, step: 5, default: 20 },
    { key: "exit", label: "Exit channel", min: 3, max: 50, step: 1, default: 10 },
    { key: "atrStop", label: "Stop (× ATR)", min: 0.5, max: 6, step: 0.5, default: 2.5 },
  ],
  signals(bars, p) {
    let pos: Signal = 0;
    return bars.map((b, i) => {
      if (i < p.entry) return null;
      const win = bars.slice(i - p.entry, i);
      const ex = bars.slice(Math.max(0, i - p.exit), i);
      const hi = Math.max(...win.map((x) => x.high));
      const lo = Math.min(...win.map((x) => x.low));
      if (b.close > hi) pos = 1;
      else if (b.close < lo) pos = -1;
      else if (pos === 1 && b.close < Math.min(...ex.map((x) => x.low))) pos = 0;
      else if (pos === -1 && b.close > Math.max(...ex.map((x) => x.high))) pos = 0;
      return pos;
    });
  },
  overlays: (bars, p) => {
    const hi = bars.map((_, i) => (i < p.entry ? NaN : Math.max(...bars.slice(i - p.entry, i).map((x) => x.high))));
    const lo = bars.map((_, i) => (i < p.entry ? NaN : Math.min(...bars.slice(i - p.entry, i).map((x) => x.low))));
    return [{ name: "High " + p.entry, values: hi }, { name: "Low " + p.entry, values: lo }];
  },
  stopDistance: atrStops,
};

export const STRATEGIES: StrategyDefinition[] = [maCrossover, rsiReversion, breakout];

export function getStrategy(id: string): StrategyDefinition {
  const s = STRATEGIES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown strategy ${id}`);
  return s;
}
