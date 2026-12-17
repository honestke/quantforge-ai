import type { Bar } from "../market/data";
import { runBacktest, type BacktestConfig, type Metrics } from "./engine";
import type { StrategyDefinition } from "./strategies";

export type Objective = (m: Metrics) => number;

/** Default objective: penalise drawdown and tiny samples instead of maximising raw return. */
export const riskAdjusted: Objective = (m) =>
  m.trades < 10 ? -Infinity : m.returnPct / Math.max(m.maxDrawdownPct, 1) + 0.1 * m.sharpe;

export interface GridPoint {
  params: Record<string, number>;
  metrics: Metrics;
  score: number;
}

export function parameterGrid(ranges: Record<string, number[]>): Record<string, number>[] {
  return Object.entries(ranges).reduce<Record<string, number>[]>(
    (acc, [k, vals]) => acc.flatMap((p) => vals.map((v) => ({ ...p, [k]: v }))),
    [{}],
  );
}

export function gridSearch(
  bars: Bar[],
  strategy: StrategyDefinition,
  ranges: Record<string, number[]>,
  config: Partial<BacktestConfig> = {},
  objective: Objective = riskAdjusted,
  fixed: Record<string, number> = {},
): GridPoint[] {
  return parameterGrid(ranges)
    .map((p) => ({ ...fixed, ...p }))
    .filter((params) => strategy.isValid?.(params) ?? true)
    .map((params) => {
      const { metrics } = runBacktest(bars, strategy, params, config);
      return { params, metrics, score: objective(metrics) };
    })
    .sort((a, b) => b.score - a.score);
}

export interface WalkForwardWindow {
  trainStart: number;
  trainEnd: number;
  testEnd: number;
  best: Record<string, number>;
  inSample: Metrics;
  outOfSample: Metrics;
}

/**
 * Rolling walk-forward analysis: optimise on each training window, then evaluate
 * the chosen parameters on the following unseen window.
 */
export function walkForward(
  bars: Bar[],
  strategy: StrategyDefinition,
  ranges: Record<string, number[]>,
  opts: { trainBars: number; testBars: number; config?: Partial<BacktestConfig>; objective?: Objective; fixed?: Record<string, number> },
): { windows: WalkForwardWindow[]; efficiency: number } {
  const windows: WalkForwardWindow[] = [];
  for (let s = 0; s + opts.trainBars + opts.testBars <= bars.length; s += opts.testBars) {
    const train = bars.slice(s, s + opts.trainBars);
    const test = bars.slice(s + opts.trainBars, s + opts.trainBars + opts.testBars);
    const [best] = gridSearch(train, strategy, ranges, opts.config, opts.objective, opts.fixed);
    if (!best) continue;
    const oos = runBacktest(test, strategy, best.params, opts.config).metrics;
    windows.push({
      trainStart: train[0].time,
      trainEnd: train[train.length - 1].time,
      testEnd: test[test.length - 1].time,
      best: best.params,
      inSample: best.metrics,
      outOfSample: oos,
    });
  }
  const isRet = windows.reduce((a, w) => a + w.inSample.returnPct / opts.trainBars, 0);
  const oosRet = windows.reduce((a, w) => a + w.outOfSample.returnPct / opts.testBars, 0);
  return { windows, efficiency: isRet === 0 ? 0 : oosRet / isRet };
}
