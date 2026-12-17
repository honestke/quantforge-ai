import type { Metrics } from "../backtest/engine";

/** Where a performance record came from. Ordered from least to most trustworthy. */
export type ResultSource =
  | "self-reported"
  | "backtest"
  | "simulated"
  | "forward-test"
  | "paper"
  | "broker-verified";

export const SOURCE_LABELS: Record<ResultSource, { label: string; note: string }> = {
  "self-reported": { label: "Self-reported", note: "Supplied by the developer; not checked by QuantForge." },
  backtest: { label: "Backtested", note: "Hypothetical results on historical data." },
  simulated: { label: "Simulated", note: "Hypothetical results from a model or Monte Carlo run." },
  "forward-test": { label: "Forward-tested", note: "Signals generated live on unseen data without real orders." },
  paper: { label: "QuantForge paper trading", note: "Executed against the QuantForge paper broker." },
  "broker-verified": { label: "Broker-verified live", note: "Read from the broker through a read-only connection." },
};

export interface PerformanceRecord {
  id: string;
  strategyId: string;
  source: ResultSource;
  metrics: Metrics;
  startCapital: number;
  startedAt: number;
  endedAt: number;
  /** Verified records are immutable; edits are refused. */
  locked: boolean;
  audit: { at: number; action: string; by: string }[];
}

export function amendRecord(r: PerformanceRecord, patch: Partial<Metrics>, by: string, now = Date.now()): PerformanceRecord {
  if (r.locked || r.source === "broker-verified") throw new Error("Verified performance records cannot be edited");
  return {
    ...r,
    metrics: { ...r.metrics, ...patch },
    audit: [...r.audit, { at: now, action: `amended ${Object.keys(patch).join(", ")}`, by }],
  };
}

/**
 * Ranking score. Never ranks by return alone: penalises drawdown, rewards
 * sample size and track-record length, and weights by evidence quality.
 */
export function rankingScore(r: PerformanceRecord): number {
  const m = r.metrics;
  const days = Math.max((r.endedAt - r.startedAt) / 86_400_000, 1);
  const evidence: Record<ResultSource, number> = {
    "self-reported": 0.2,
    backtest: 0.4,
    simulated: 0.3,
    "forward-test": 0.6,
    paper: 0.7,
    "broker-verified": 1,
  };
  const calmarLike = m.returnPct / Math.max(m.maxDrawdownPct, 2);
  const sample = Math.min(1, m.trades / 100);
  const duration = Math.min(1, days / 365);
  return (calmarLike + 0.2 * m.sharpe) * sample * (0.5 + 0.5 * duration) * evidence[r.source];
}
