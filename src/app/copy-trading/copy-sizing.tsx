"use client";

import { useState } from "react";
import { Badge, Card, Notice } from "@/components/ui";
import { COPY_DISCLOSURE, sizeCopiedTrade, type SizingMode } from "@/lib/copy/sizing";

const MODELS = [
  { name: "Strategy software licence", who: "User runs the robot on their own account", note: "Software sale; user makes all decisions." },
  { name: "Automated execution (Model A)", who: "User-owned or purchased robot", note: "User activates and can stop it at any time." },
  { name: "Copy trading", who: "Provider signals mirrored with follower limits", note: "May require licensing in many jurisdictions." },
  { name: "Authorised strategy provider (Model B)", who: "Provider executes a specified strategy on the user's account", note: "Requires legal review per jurisdiction; time-limited, revocable authorisation; no fund access." },
  { name: "Discretionary portfolio management", who: "Manager decides trades freely", note: "Not offered. Requires an investment-management licence." },
];

export function CopySizing() {
  const [kind, setKind] = useState<SizingMode["kind"]>("risk");
  const [value, setValue] = useState(1);
  const [equity, setEquity] = useState(5000);
  const [alloc, setAlloc] = useState(50);
  const [inUse, setInUse] = useState(0);

  const mode: SizingMode = kind === "fixed" ? { kind, units: value } : kind === "proportional" ? { kind, multiplier: value } : { kind, riskPct: value };
  const trade = { symbol: "EURUSD", units: 200_000, price: 1.1, stopLoss: 1.096, providerEquity: 100_000 };
  const r = sizeCopiedTrade(trade, equity, inUse, { mode, maxAllocation: alloc / 100, allowedSymbols: [], leverage: 30 });

  return (
    <div className="space-y-4">
      <Notice>{COPY_DISCLOSURE}</Notice>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Follower sizing calculator">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <label className="text-muted">Mode
              <select className="mt-1 w-full" value={kind} onChange={(e) => { const k = e.target.value as SizingMode["kind"]; setKind(k); setValue(k === "fixed" ? 10_000 : 1); }}>
                <option value="fixed">Fixed units</option>
                <option value="proportional">Proportional to equity</option>
                <option value="risk">Risk-based (% equity at stop)</option>
              </select>
            </label>
            <label className="text-muted">{kind === "fixed" ? "Units" : kind === "proportional" ? "Multiplier" : "Risk %"}
              <input type="number" className="mt-1 w-full num" value={value} onChange={(e) => setValue(Number(e.target.value))} /></label>
            <label className="text-muted">Your equity ($)<input type="number" className="mt-1 w-full num" value={equity} onChange={(e) => setEquity(Number(e.target.value))} /></label>
            <label className="text-muted">Max allocation %<input type="number" className="mt-1 w-full num" value={alloc} onChange={(e) => setAlloc(Number(e.target.value))} /></label>
            <label className="text-muted">Notional already copied ($)<input type="number" className="mt-1 w-full num" value={inUse} onChange={(e) => setInUse(Number(e.target.value))} /></label>
          </div>
          <div className="mt-4 rounded-md bg-panel-2 p-3 text-xs">
            <div className="text-muted">Provider trade: BUY 200,000 EURUSD @ 1.1000, SL 1.0960 · provider equity $100,000</div>
            <div className="mt-2 flex items-center gap-2">
              <Badge color={r.skipped ? "amber" : "green"}>{r.skipped ? "Skipped" : "Copied"}</Badge>
              <span className="num text-base">{r.units.toLocaleString()} units</span>
            </div>
            {r.reason && <div className="mt-1 text-warn">{r.reason}</div>}
          </div>
        </Card>
        <Card title="Service models — kept distinct">
          <ul className="space-y-3 text-xs">
            {MODELS.map((m) => (
              <li key={m.name}>
                <div className="font-medium">{m.name}</div>
                <div className="text-muted">{m.who}. {m.note}</div>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] text-muted">Copy trading and managed execution stay disabled until the licensing review in docs/COMPLIANCE.md is complete for each jurisdiction.</p>
        </Card>
      </div>
    </div>
  );
}
