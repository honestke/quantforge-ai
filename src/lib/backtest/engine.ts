import type { Bar } from "../market/data";
import { evaluateNewsRules, type EconomicEvent, type NewsRule } from "../news/calendar";
import type { Signal, StrategyDefinition } from "./strategies";

export interface BacktestConfig {
  symbol: string;
  initialCapital: number;
  /** Fraction of equity risked per trade when a stop distance is known. */
  riskPerTrade: number;
  /** Round-trip spread in price units, paid half on entry, half on exit. */
  spread: number;
  /** Commission per unit per side, in account currency. */
  commissionPerUnit: number;
  /** Slippage in price units applied against every fill. */
  slippage: number;
  /** Optional take-profit as a multiple of the stop distance. */
  takeProfitR?: number;
  maxUnits?: number;
  /** Fee as a fraction of notional, per side (e.g. 0.001 = 0.1%). */
  feeRate?: number;
  /** Smallest tradable size; sizes are rounded down to a multiple. Default 1. */
  unitStep?: number;
  /** Cap on position notional as a multiple of equity (1 = no leverage). Default: no cap. */
  maxLeverage?: number;
  /** Spot markets cannot short: short signals then only close longs. Default true. */
  allowShort?: boolean;
  news?: { events: EconomicEvent[]; rules: NewsRule[] };
}

export interface Trade {
  side: 1 | -1;
  entryTime: number;
  exitTime: number;
  entryPrice: number;
  exitPrice: number;
  units: number;
  pnl: number;
  exitReason: "signal" | "stop" | "take-profit" | "news" | "end";
}

export interface Metrics {
  netProfit: number;
  returnPct: number;
  maxDrawdownPct: number;
  winRate: number;
  profitFactor: number;
  trades: number;
  avgTrade: number;
  sharpe: number;
  exposurePct: number;
}

export interface BacktestResult {
  trades: Trade[];
  equity: { time: number; equity: number }[];
  metrics: Metrics;
  newsImpact: { blockedEntries: number; reducedEntries: number; newsExits: number };
}

const DEFAULTS: BacktestConfig = {
  symbol: "EURUSD",
  initialCapital: 10_000,
  riskPerTrade: 0.01,
  spread: 0.0001,
  commissionPerUnit: 0.000035,
  slippage: 0.00002,
};

/**
 * Event-driven, bar-by-bar backtester.
 * - Signals computed on bar i close are filled at bar i+1 open (no look-ahead).
 * - Stops/targets are checked against each bar's high/low; if both are touched
 *   in one bar the stop is assumed to fill first (conservative).
 * - Costs: spread, slippage and commission on every fill.
 */
export function runBacktest(
  bars: Bar[],
  strategy: StrategyDefinition,
  params: Record<string, number>,
  config: Partial<BacktestConfig> = {},
): BacktestResult {
  const cfg = { ...DEFAULTS, ...config };
  const signals: Signal[] = strategy.signals(bars, params);
  const stops = strategy.stopDistance?.(bars, params) ?? [];
  const halfSpread = cfg.spread / 2;

  let cash = cfg.initialCapital;
  let pos: { side: 1 | -1; units: number; entry: number; time: number; stop?: number; target?: number } | null = null;
  const trades: Trade[] = [];
  const equity: { time: number; equity: number }[] = [];
  const newsImpact = { blockedEntries: 0, reducedEntries: 0, newsExits: 0 };
  let barsInMarket = 0;

  const close = (price: number, time: number, reason: Trade["exitReason"]) => {
    if (!pos) return;
    const fill = price - pos.side * (halfSpread + cfg.slippage);
    const pnl = pos.side * (fill - pos.entry) * pos.units - cfg.commissionPerUnit * pos.units - (cfg.feeRate ?? 0) * fill * pos.units;
    cash += pnl;
    trades.push({
      side: pos.side,
      entryTime: pos.time,
      exitTime: time,
      entryPrice: pos.entry,
      exitPrice: fill,
      units: pos.units,
      pnl,
      exitReason: reason,
    });
    pos = null;
  };

  for (let i = 1; i < bars.length; i++) {
    const bar = bars[i];
    const sig = signals[i - 1];
    const news = cfg.news ? evaluateNewsRules(bar.time, cfg.symbol, cfg.news.events, cfg.news.rules) : null;

    // 1. Act on previous bar's signal at this bar's open.
    if (pos && news?.closePositions) {
      close(bar.open, bar.time, "news");
      newsImpact.newsExits++;
    }
    if (pos && sig !== null && sig !== pos.side) close(bar.open, bar.time, "signal");
    if (!pos && (sig === 1 || (sig === -1 && cfg.allowShort !== false))) {
      if (news && (!news.allowEntry || news.paused)) {
        newsImpact.blockedEntries++;
      } else {
        const stopDist = stops[i - 1];
        const equityNow = cash;
        let units: number;
        if (stopDist && Number.isFinite(stopDist) && stopDist > 0) {
          units = (equityNow * cfg.riskPerTrade) / stopDist;
        } else {
          units = (equityNow * cfg.riskPerTrade * 10) / bar.open; // fallback: 10% notional at 1% risk
        }
        if (news && news.sizeFactor < 1) {
          units *= news.sizeFactor;
          newsImpact.reducedEntries++;
        }
        if (cfg.maxUnits) units = Math.min(units, cfg.maxUnits);
        const entry: number = bar.open + sig * (halfSpread + cfg.slippage);
        if (cfg.maxLeverage) units = Math.min(units, (equityNow * cfg.maxLeverage) / (entry * (1 + (cfg.feeRate ?? 0))));
        const step = cfg.unitStep ?? 1;
        units = Math.floor(units / step + 1e-9) * step;
        if (units > 0) {
          cash -= cfg.commissionPerUnit * units + (cfg.feeRate ?? 0) * entry * units;
          pos = { side: sig, units, entry, time: bar.time };
          if (stopDist && stopDist > 0) {
            pos.stop = entry - sig * stopDist;
            if (cfg.takeProfitR) pos.target = entry + sig * stopDist * cfg.takeProfitR;
          }
        }
      }
    }

    // 2. Intrabar stop / target checks.
    if (pos) {
      barsInMarket++;
      const hitStop = pos.stop !== undefined && (pos.side === 1 ? bar.low <= pos.stop : bar.high >= pos.stop);
      const hitTarget = pos.target !== undefined && (pos.side === 1 ? bar.high >= pos.target : bar.low <= pos.target);
      if (hitStop) close(pos.stop!, bar.time, "stop");
      else if (hitTarget) close(pos.target!, bar.time, "take-profit");
    }

    // 3. Mark to market.
    const open = pos as typeof pos;
    const mtm = open ? open.side * (bar.close - open.entry) * open.units : 0;
    equity.push({ time: bar.time, equity: cash + mtm });
  }

  if (pos) close(bars[bars.length - 1].close, bars[bars.length - 1].time, "end");
  if (equity.length) equity[equity.length - 1].equity = cash;

  return {
    trades,
    equity,
    metrics: computeMetrics(trades, equity, cfg.initialCapital, barsInMarket, Math.max(bars.length - 1, 1)),
    newsImpact,
  };
}

export function computeMetrics(
  trades: Trade[],
  equity: { equity: number }[],
  initial: number,
  barsInMarket = 0,
  totalBars = 1,
): Metrics {
  const final = equity.length ? equity[equity.length - 1].equity : initial;
  let peak = initial;
  let maxDd = 0;
  for (const p of equity) {
    peak = Math.max(peak, p.equity);
    maxDd = Math.max(maxDd, (peak - p.equity) / peak);
  }
  const wins = trades.filter((t) => t.pnl > 0);
  const grossWin = wins.reduce((a, t) => a + t.pnl, 0);
  const grossLoss = -trades.filter((t) => t.pnl <= 0).reduce((a, t) => a + t.pnl, 0);

  const rets: number[] = [];
  for (let i = 1; i < equity.length; i++) rets.push(equity[i].equity / equity[i - 1].equity - 1);
  const mean = rets.reduce((a, b) => a + b, 0) / Math.max(rets.length, 1);
  const sd = Math.sqrt(rets.reduce((a, r) => a + (r - mean) ** 2, 0) / Math.max(rets.length - 1, 1));

  return {
    netProfit: final - initial,
    returnPct: ((final - initial) / initial) * 100,
    maxDrawdownPct: maxDd * 100,
    winRate: trades.length ? (wins.length / trades.length) * 100 : 0,
    profitFactor: grossLoss === 0 ? (grossWin > 0 ? Infinity : 0) : grossWin / grossLoss,
    trades: trades.length,
    avgTrade: trades.length ? (final - initial) / trades.length : 0,
    // Per-bar Sharpe scaled by sqrt(bars) as a sample-size-aware score, not annualised.
    sharpe: sd === 0 ? 0 : (mean / sd) * Math.sqrt(rets.length),
    exposurePct: (barsInMarket / totalBars) * 100,
  };
}

/** Cost presets. Crypto spot: 0.1% fee per side, ~1 bp spread, ~2 bp slippage, no leverage, no shorting. */
export function costPreset(kind: "fx" | "crypto-spot", refPrice: number): Partial<BacktestConfig> {
  if (kind === "fx") return { spread: 0.0001, slippage: 0.00002, commissionPerUnit: 0.000035, unitStep: 1000, maxLeverage: 30, allowShort: true, feeRate: 0 };
  return { spread: refPrice * 0.0001, slippage: refPrice * 0.0002, commissionPerUnit: 0, feeRate: 0.001, unitStep: 0.00001, maxLeverage: 1, allowShort: false };
}
