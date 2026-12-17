/**
 * Strategy deployment lifecycle.
 *
 *   draft → backtested → forward-testing → paper → live
 *
 * Rules enforced here:
 * - Stages only advance by an explicit user action; nothing promotes itself.
 * - Going live needs a separate, recorded authorisation with risk limits and an
 *   acknowledged risk disclosure, tied to one broker account.
 * - Emergency stop is always allowed from any running stage.
 */
import type { RiskLimits } from "../risk/engine";

export type Stage = "draft" | "backtested" | "forward-testing" | "paper" | "live" | "stopped";

export interface LiveAuthorization {
  userId: string;
  brokerAccountId: string;
  limits: RiskLimits;
  disclosureVersion: string;
  acknowledgedAt: number;
  expiresAt?: number;
}

export interface Deployment {
  id: string;
  strategyId: string;
  stage: Stage;
  history: { at: number; from: Stage; to: Stage; by: string; note?: string }[];
  authorization?: LiveAuthorization;
}

export type Transition =
  | { kind: "record-backtest"; by: string; trades: number }
  | { kind: "start-forward-test"; by: string }
  | { kind: "deploy-paper"; by: string; forwardTestDays: number }
  | { kind: "authorize-live"; by: string; auth: LiveAuthorization }
  | { kind: "emergency-stop"; by: string; reason: string };

export const MIN_BACKTEST_TRADES = 30;
export const MIN_FORWARD_TEST_DAYS = 14;

export class TransitionError extends Error {}

export function transition(d: Deployment, t: Transition, now = Date.now()): Deployment {
  const go = (to: Stage, note?: string, extra: Partial<Deployment> = {}): Deployment => ({
    ...d,
    ...extra,
    stage: to,
    history: [...d.history, { at: now, from: d.stage, to, by: t.by, note }],
  });

  switch (t.kind) {
    case "emergency-stop":
      return go("stopped", t.reason);
    case "record-backtest":
      if (d.stage !== "draft") throw new TransitionError("Backtest can only be recorded from draft");
      if (t.trades < MIN_BACKTEST_TRADES)
        throw new TransitionError(`Backtest needs at least ${MIN_BACKTEST_TRADES} trades (had ${t.trades})`);
      return go("backtested");
    case "start-forward-test":
      if (d.stage !== "backtested") throw new TransitionError("Forward testing requires a completed backtest");
      return go("forward-testing");
    case "deploy-paper":
      if (d.stage !== "forward-testing") throw new TransitionError("Paper trading requires forward testing first");
      if (t.forwardTestDays < MIN_FORWARD_TEST_DAYS)
        throw new TransitionError(`Forward test for at least ${MIN_FORWARD_TEST_DAYS} days first`);
      return go("paper");
    case "authorize-live": {
      if (d.stage !== "paper") throw new TransitionError("Live execution can only be authorised from paper trading");
      if (t.auth.userId !== t.by) throw new TransitionError("Only the account owner can authorise live execution");
      if (!t.auth.disclosureVersion || !t.auth.acknowledgedAt)
        throw new TransitionError("Risk disclosure must be acknowledged");
      if (t.auth.expiresAt !== undefined && t.auth.expiresAt <= now) throw new TransitionError("Authorisation already expired");
      return go("live", `Authorised for account ${t.auth.brokerAccountId}`, { authorization: t.auth });
    }
  }
}

/** Live deployments whose authorisation has expired must stop trading. */
export function isLiveAuthorized(d: Deployment, now = Date.now()): boolean {
  return d.stage === "live" && !!d.authorization && (d.authorization.expiresAt === undefined || d.authorization.expiresAt > now);
}
