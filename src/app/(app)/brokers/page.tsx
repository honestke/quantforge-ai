import type { Metadata } from "next";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { INTEGRATIONS } from "@/lib/brokers/capabilities";
import type { Operation, Support } from "@/lib/brokers/types";
import { PaperAccount } from "./paper-account";

export const metadata: Metadata = { title: "Connect Broker" };

const OPS: [Operation, string][] = [
  ["account.read", "Account"],
  ["positions.read", "Positions"],
  ["orders.read", "Orders"],
  ["history.read", "History"],
  ["order.place", "Place"],
  ["order.modify", "Modify SL/TP"],
  ["position.close", "Close"],
  ["stream.quotes", "Quotes"],
];

const CELL: Record<Support, { t: string; c: string }> = {
  supported: { t: "✓", c: "text-accent" },
  planned: { t: "planned", c: "text-warn" },
  "not-supported": { t: "—", c: "text-muted" },
  "depends-on-broker": { t: "broker", c: "text-accent-2" },
};

const STEPS = [
  "Select your trading platform",
  "Read the connection requirements",
  "Authenticate with the platform's supported method",
  "Select the account to connect",
  "Authorise the requested permissions",
  "Verify connectivity",
  "View your account information",
];

const MT5_STEPS = [
  "Create a pairing code in QuantForge. It works once and lasts 10 minutes.",
  "Download QuantForgeBridge.mq5, put it in MQL5/Experts (File → Open Data Folder) and compile it in MetaEditor.",
  "In MT5, go to Tools → Options → Expert Advisors. Allow algorithmic trading and allow WebRequest for the QuantForge bridge URL.",
  "Attach the EA to any one chart, then enter the bridge URL and your pairing code.",
  "Your account appears here within seconds. Revoke it here at any time, or remove the EA from the chart.",
];

export default function Page() {
  return (
    <div className="space-y-4">
      <PageHeader title="Connect Broker" sub="Keep your capital with your broker. QuantForge reads your account and, only when you authorise it, sends trading instructions. It can never withdraw or transfer funds." />
      <Notice>
        QuantForge never asks for your broker password in a form. MT5/MT4 connect through a bridge Expert Advisor you run in your own terminal; API-based brokers use OAuth or trade-only API keys with withdrawals disabled.
      </Notice>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <PaperAccount />
        <Card title="Connection flow">
          <ol className="space-y-2 text-sm">
            {STEPS.map((s, i) => (
              <li key={s} className="flex gap-2"><span className="num text-muted">{i + 1}.</span>{s}</li>
            ))}
          </ol>
        </Card>
      </div>

      <Card title="Connect MetaTrader 5" right={<Badge color="blue">Bridge EA</Badge>}>
        <div className="grid gap-4 md:grid-cols-2">
          <ol className="space-y-2 text-sm">
            {MT5_STEPS.map((s, i) => (
              <li key={i} className="flex gap-2"><span className="num text-muted">{i + 1}.</span><span>{s}</span></li>
            ))}
          </ol>
          <div className="space-y-2 text-xs text-muted">
            <p><span className="text-text">Your password stays in MT5.</span> The EA only makes outbound HTTPS requests, and QuantForge holds a revocable token for this one terminal.</p>
            <p><span className="text-text">Limits in the terminal too:</span> maximum lots, allowed symbols, report-only mode, and by default no changes to positions QuantForge did not open.</p>
            <p><span className="text-text">Fails safe:</span> if the connection drops, no new instructions run, and your stop-loss and take-profit stay with the broker.</p>
            <Notice tone="blue">Pairing codes are created here once accounts and a deployed bridge are connected. Until then, run the bridge yourself (see docs/MT5_BRIDGE.md).</Notice>
          </div>
        </div>
      </Card>

      <Card title="Capability matrix">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-muted">
              <tr>
                <th className="text-left font-normal py-1 pr-3">Platform</th>
                <th className="text-left font-normal py-1 pr-3">Status</th>
                {OPS.map(([, l]) => <th key={l} className="text-left font-normal py-1 pr-3">{l}</th>)}
              </tr>
            </thead>
            <tbody>
              {INTEGRATIONS.map((i) => (
                <tr key={i.id} className="border-t border-line">
                  <td className="py-1.5 pr-3 font-medium">{i.name}</td>
                  <td className="py-1.5 pr-3"><Badge color={i.status === "implemented" ? "green" : i.status === "bridge-required" ? "blue" : "amber"}>{i.status}</Badge></td>
                  {OPS.map(([op]) => <td key={op} className={`py-1.5 pr-3 ${CELL[i.capabilities[op]].c}`}>{CELL[i.capabilities[op]].t}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">MT5 operations are supported by the bridge protocol and client; they work once the bridge service and EA are deployed (see docs/MT5_BRIDGE.md). Withdrawals, transfers and ownership changes are not available on any connector.</p>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {INTEGRATIONS.filter((i) => i.id !== "paper").map((i) => (
          <Card key={i.id} title={i.name} right={<Badge color={i.status === "bridge-required" ? "blue" : "amber"}>{i.status}</Badge>}>
            <dl className="space-y-2 text-xs">
              <div><dt className="text-muted">Authentication</dt><dd>{i.authMethod}</dd></div>
              <div><dt className="text-muted">Architecture</dt><dd>{i.architecture}</dd></div>
              <div><dt className="text-muted">Notes</dt><dd>{i.notes}</dd></div>
            </dl>
          </Card>
        ))}
      </div>
    </div>
  );
}
