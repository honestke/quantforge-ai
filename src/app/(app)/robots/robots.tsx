"use client";

import { useState } from "react";
import { Badge, Card, Notice } from "@/components/ui";
import {
  MIN_BACKTEST_TRADES,
  MIN_FORWARD_TEST_DAYS,
  transition,
  type Deployment,
  type Stage,
  type Transition,
} from "@/lib/execution/deployment";
import { DEFAULT_LIMITS, checkOrder, type RiskLimits } from "@/lib/risk/engine";

const STAGES: Stage[] = ["draft", "backtested", "forward-testing", "paper", "live"];
const USER = "you";
// Fixed timestamp keeps rendering deterministic; real deployments are stamped by the server.
const NOW = Date.UTC(2026, 11, 17, 12);

export function Robots() {
  const [dep, setDep] = useState<Deployment>({ id: "d1", strategyId: "ma-crossover", stage: "draft", history: [] });
  const [error, setError] = useState<string | null>(null);
  const [ack, setAck] = useState(false);
  const [limits, setLimits] = useState<RiskLimits>(DEFAULT_LIMITS);

  const apply = (t: Transition) => {
    try {
      setDep(transition(dep, t, NOW + dep.history.length * 60_000));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const order = { symbol: "EURUSD", side: "buy" as const, units: 50_000, price: 1.1, stopLoss: 1.095, time: NOW };
  const acct = { balance: 10_000, equity: 9_850, dayStartEquity: 10_000, peakEquity: 10_400, openPositions: 2, killSwitch: dep.stage === "stopped" };
  const decision = checkOrder(order, acct, limits);
  const setL = (k: keyof RiskLimits, v: number) => setLimits({ ...limits, [k]: v });

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Deployment lifecycle — MA crossover" right={<Badge color={dep.stage === "live" ? "red" : dep.stage === "stopped" ? "gray" : "blue"}>{dep.stage}</Badge>}>
        <ol className="mb-4 flex flex-wrap gap-1 text-xs">
          {STAGES.map((s) => (
            <li key={s} className={`rounded px-2 py-1 border ${s === dep.stage ? "border-accent text-accent" : STAGES.indexOf(s) < STAGES.indexOf(dep.stage) ? "border-line text-text" : "border-line text-muted"}`}>{s}</li>
          ))}
        </ol>
        <div className="flex flex-wrap gap-2 text-xs">
          <Btn onClick={() => apply({ kind: "record-backtest", by: USER, trades: 64 })}>Record backtest (64 trades)</Btn>
          <Btn onClick={() => apply({ kind: "start-forward-test", by: USER })}>Start forward test</Btn>
          <Btn onClick={() => apply({ kind: "deploy-paper", by: USER, forwardTestDays: 21 })}>Deploy to paper (21 days forward)</Btn>
        </div>
        <div className="mt-4 rounded-md border border-bad/30 p-3">
          <div className="text-xs font-medium text-bad mb-2">Live execution authorisation</div>
          <label className="flex items-start gap-2 text-xs text-muted">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5" />
            I understand that live trading can lose more than expected, that past and simulated results do not guarantee future results, and that I can stop this robot at any time.
          </label>
          <Btn className="mt-2" onClick={() => apply({
            kind: "authorize-live",
            by: USER,
            auth: { userId: USER, brokerAccountId: "demo-mt5-••••4821", limits, disclosureVersion: ack ? "2026-12" : "", acknowledgedAt: ack ? NOW : 0, expiresAt: NOW + 30 * 86_400_000 },
          })}>Authorise live (30 days)</Btn>
          <p className="mt-2 text-[11px] text-muted">Demo only: no broker is connected, so nothing is sent anywhere.</p>
        </div>
        <button className="mt-4 w-full rounded-md bg-bad/20 border border-bad/50 py-2 text-sm font-medium text-bad" onClick={() => apply({ kind: "emergency-stop", by: USER, reason: "Manual emergency stop" })}>
          Emergency stop
        </button>
        {error && <div className="mt-3"><Notice>{error}</Notice></div>}
        <div className="mt-4 text-xs text-muted">
          Gates: backtest ≥ {MIN_BACKTEST_TRADES} trades · forward test ≥ {MIN_FORWARD_TEST_DAYS} days · live only from paper, by the account owner, with disclosure acknowledged.
        </div>
        {dep.history.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs num">
            {dep.history.map((h, i) => (
              <li key={i}>{new Date(h.at).toISOString().slice(11, 16)} · {h.from} → {h.to}{h.note ? ` · ${h.note}` : ""}</li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Risk limits (set by the account owner)">
        <div className="grid grid-cols-2 gap-3 text-xs">
          <Num label="Max daily loss %" v={limits.maxDailyLossPct} on={(v) => setL("maxDailyLossPct", v)} />
          <Num label="Max drawdown %" v={limits.maxDrawdownPct} on={(v) => setL("maxDrawdownPct", v)} />
          <Num label="Max risk / trade %" v={limits.maxRiskPerTradePct} on={(v) => setL("maxRiskPerTradePct", v)} />
          <Num label="Max position units" v={limits.maxPositionUnits} on={(v) => setL("maxPositionUnits", v)} />
          <Num label="Max open positions" v={limits.maxOpenPositions} on={(v) => setL("maxOpenPositions", v)} />
        </div>
        <div className="mt-4 rounded-md bg-panel-2 p-3 text-xs">
          <div className="text-muted mb-1">Pre-trade check · example order</div>
          <div className="num">BUY 50,000 EURUSD @ 1.10000, SL 1.09500 · equity $9,850 (day start $10,000, peak $10,400), 2 open</div>
          <div className="mt-2 flex items-center gap-2">
            <Badge color={decision.approved ? "green" : "red"}>{decision.approved ? "Approved" : "Rejected"}</Badge>
            <span className="num">size → {decision.units.toLocaleString()} units</span>
            {decision.haltDeployment && <Badge color="red">halts deployment</Badge>}
          </div>
          {decision.violations.length > 0 && (
            <ul className="mt-2 list-disc pl-4 text-bad">{decision.violations.map((v) => <li key={v}>{v}</li>)}</ul>
          )}
          {decision.approved && decision.units < order.units && (
            <p className="mt-2 text-muted">Size reduced from 50,000 so the loss at the stop stays within {limits.maxRiskPerTradePct}% of equity.</p>
          )}
        </div>
        <p className="mt-3 text-xs text-muted">Strategy providers and robots can never withdraw or transfer funds or change account ownership: connectors expose no such operation.</p>
      </Card>
    </div>
  );
}

function Btn({ children, onClick, className = "" }: { children: React.ReactNode; onClick: () => void; className?: string }) {
  return <button onClick={onClick} className={`rounded-md border border-line bg-panel-2 px-2.5 py-1.5 hover:border-accent/50 ${className}`}>{children}</button>;
}

function Num({ label, v, on }: { label: string; v: number; on: (v: number) => void }) {
  return (
    <label className="text-muted">
      {label}
      <input type="number" className="mt-1 w-full num" value={v} onChange={(e) => on(Number(e.target.value))} />
    </label>
  );
}
