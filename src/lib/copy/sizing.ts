/**
 * Copy-trading position sizing. The provider's size is never copied blindly:
 * the follower's chosen mode, allocation cap and risk limits always apply.
 */

export type SizingMode =
  | { kind: "fixed"; units: number }
  | { kind: "proportional"; multiplier: number }
  | { kind: "risk"; riskPct: number };

export interface FollowerSettings {
  mode: SizingMode;
  /** Max share of follower equity allocated to this provider, 0-1. */
  maxAllocation: number;
  allowedSymbols: string[];
  /** Notional value per unit / leverage gives margin; simplified to notional cap here. */
  leverage: number;
}

export interface ProviderTrade {
  symbol: string;
  units: number;
  price: number;
  stopLoss?: number;
  providerEquity: number;
}

export interface CopyResult {
  units: number;
  skipped: boolean;
  reason?: string;
}

export function sizeCopiedTrade(
  trade: ProviderTrade,
  followerEquity: number,
  allocatedNotionalInUse: number,
  s: FollowerSettings,
): CopyResult {
  if (s.allowedSymbols.length && !s.allowedSymbols.includes(trade.symbol)) {
    return { units: 0, skipped: true, reason: `${trade.symbol} not in follower's allowed instruments` };
  }
  let units: number;
  switch (s.mode.kind) {
    case "fixed":
      units = s.mode.units;
      break;
    case "proportional":
      units = trade.units * (followerEquity / trade.providerEquity) * s.mode.multiplier;
      break;
    case "risk": {
      if (trade.stopLoss === undefined) return { units: 0, skipped: true, reason: "Risk-based sizing needs a provider stop-loss" };
      const perUnit = Math.abs(trade.price - trade.stopLoss);
      units = perUnit > 0 ? (followerEquity * s.mode.riskPct) / 100 / perUnit : 0;
      break;
    }
  }
  const capNotional = followerEquity * s.maxAllocation * s.leverage - allocatedNotionalInUse;
  const maxUnits = Math.max(0, capNotional / trade.price);
  units = Math.floor(Math.min(units, maxUnits) + 1e-6);
  if (units <= 0) return { units: 0, skipped: true, reason: "Allocation cap reached or size rounds to zero" };
  return { units, skipped: false };
}

export const COPY_DISCLOSURE =
  "Copied trades can differ from the provider's results because of spreads, execution latency, slippage, leverage, account size and broker conditions. Past performance does not guarantee future results.";
