/**
 * Pre-trade risk engine. Every order from a robot, a copy-trading subscription or
 * an authorised strategy provider passes through `checkOrder` before it reaches a
 * broker connector. Limits are set by the account owner and cannot be raised by a
 * provider.
 */

export interface RiskLimits {
  maxDailyLossPct: number;
  maxDrawdownPct: number;
  maxRiskPerTradePct: number;
  maxPositionUnits: number;
  maxOpenPositions: number;
  allowedSymbols: string[]; // empty = all
  /** Allowed trading sessions as UTC hour ranges, e.g. [{from:7,to:16}]. Empty = always. */
  sessions: { from: number; to: number }[];
}

export interface AccountState {
  balance: number;
  equity: number;
  /** Equity at the start of the current trading day. */
  dayStartEquity: number;
  /** Highest equity recorded since the limits were set. */
  peakEquity: number;
  openPositions: number;
  killSwitch: boolean;
}

export interface OrderIntent {
  symbol: string;
  side: "buy" | "sell";
  units: number;
  price: number;
  stopLoss?: number;
  time: number;
}

export interface RiskDecision {
  approved: boolean;
  /** Units after any reduction. */
  units: number;
  violations: string[];
  /** If true the deployment must be halted, not just the order rejected. */
  haltDeployment: boolean;
}

export const DEFAULT_LIMITS: RiskLimits = {
  maxDailyLossPct: 3,
  maxDrawdownPct: 10,
  maxRiskPerTradePct: 1,
  maxPositionUnits: 100_000,
  maxOpenPositions: 5,
  allowedSymbols: [],
  sessions: [],
};

export function checkOrder(order: OrderIntent, acct: AccountState, limits: RiskLimits): RiskDecision {
  const v: string[] = [];
  let halt = false;
  let units = order.units;

  if (acct.killSwitch) {
    v.push("Emergency stop is active");
    halt = true;
  }
  const dailyLoss = ((acct.dayStartEquity - acct.equity) / acct.dayStartEquity) * 100;
  if (dailyLoss >= limits.maxDailyLossPct) {
    v.push(`Daily loss ${dailyLoss.toFixed(2)}% reached limit ${limits.maxDailyLossPct}%`);
    halt = true;
  }
  const dd = ((acct.peakEquity - acct.equity) / acct.peakEquity) * 100;
  if (dd >= limits.maxDrawdownPct) {
    v.push(`Drawdown ${dd.toFixed(2)}% reached limit ${limits.maxDrawdownPct}%`);
    halt = true;
  }
  if (acct.openPositions >= limits.maxOpenPositions) v.push(`Already ${acct.openPositions} open positions (max ${limits.maxOpenPositions})`);
  if (limits.allowedSymbols.length && !limits.allowedSymbols.includes(order.symbol)) v.push(`${order.symbol} is not an allowed instrument`);
  if (limits.sessions.length) {
    const h = new Date(order.time).getUTCHours();
    const inSession = limits.sessions.some((s) => (s.from <= s.to ? h >= s.from && h < s.to : h >= s.from || h < s.to));
    if (!inSession) v.push(`Outside allowed trading sessions (UTC hour ${h})`);
  }
  if (order.stopLoss === undefined) {
    v.push("Order has no stop-loss; risk per trade cannot be bounded");
  } else {
    const riskPerUnit = Math.abs(order.price - order.stopLoss);
    const maxUnitsByRisk = riskPerUnit > 0 ? Math.floor((acct.equity * limits.maxRiskPerTradePct) / 100 / riskPerUnit + 1e-6) : 0;
    units = Math.min(units, maxUnitsByRisk);
  }
  units = Math.min(units, limits.maxPositionUnits);
  if (units <= 0 && v.length === 0) v.push("Position size reduced to zero by risk limits");

  return { approved: v.length === 0 && units > 0, units: Math.max(units, 0), violations: v, haltDeployment: halt };
}
