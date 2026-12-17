import type { Operation, Support } from "./types";

export interface PlatformIntegration {
  id: string;
  name: string;
  /** Honest implementation status in this codebase. */
  status: "implemented" | "bridge-required" | "planned";
  authMethod: string;
  architecture: string;
  notes: string;
  capabilities: Record<Operation, Support>;
}

const all = (s: Support): Record<Operation, Support> => ({
  "account.read": s,
  "positions.read": s,
  "orders.read": s,
  "history.read": s,
  "order.place": s,
  "order.modify": s,
  "position.close": s,
  "stream.quotes": s,
});

/**
 * Capability matrix. Nothing is listed as supported unless the code path exists
 * in this repository. Keep docs/CAPABILITIES.md in step with this file.
 */
export const INTEGRATIONS: PlatformIntegration[] = [
  {
    id: "paper",
    name: "QuantForge Paper",
    status: "implemented",
    authMethod: "None (internal simulated account)",
    architecture: "In-process simulated broker with spread, slippage and margin.",
    notes: "Default target for every new deployment. Fills against the latest quote supplied to it.",
    capabilities: { ...all("supported"), "stream.quotes": "not-supported" },
  },
  {
    id: "mt5",
    name: "MetaTrader 5",
    status: "bridge-required",
    authMethod: "User attaches the QuantForge Bridge EA in their own MT5 terminal and enters a one-time pairing code; the EA then uses a revocable per-terminal token. No broker password is sent to QuantForge.",
    architecture:
      "MT5 terminal (user's PC or VPS) → QuantForge Bridge EA (MQL5, outbound HTTPS polling) → bridge service → platform. The EA pushes account state every 2 s and executes queued instructions with expiry and exactly-once safeguards. The MetaTrader5 Python package only talks to a terminal on the same Windows machine, so it is not used as a remote connector.",
    notes: "EA (mql5/Experts/QuantForgeBridge.mq5), bridge service (bridge/) and client are built and tested end to end against a simulated EA. The EA has not yet been compiled or run in a real terminal; needs a deployed bridge on HTTPS.",
    capabilities: {
      "account.read": "supported",
      "positions.read": "supported",
      "orders.read": "supported",
      "history.read": "supported",
      "order.place": "supported",
      "order.modify": "supported",
      "position.close": "supported",
      "stream.quotes": "planned",
    },
  },
  {
    id: "mt4",
    name: "MetaTrader 4",
    status: "planned",
    authMethod: "Same bridge-EA model as MT5 (MQL4).",
    architecture: "MT4 terminal → Bridge EA (MQL4) → QuantForge bridge API.",
    notes: "Shares the MT5 bridge protocol; MQL4 port not started.",
    capabilities: all("planned"),
  },
  {
    id: "ctrader",
    name: "cTrader",
    status: "planned",
    authMethod: "OAuth 2.0 via cTrader Open API application.",
    architecture: "Server-side Open API (protobuf over TLS) client.",
    notes: "Requires a registered Open API application.",
    capabilities: all("planned"),
  },
  {
    id: "ibkr",
    name: "Interactive Brokers",
    status: "planned",
    authMethod: "Client Portal Web API (OAuth for third parties needs IBKR approval) or TWS API via user-run gateway.",
    architecture: "Gateway or OAuth Web API connector.",
    notes: "Third-party OAuth access needs IBKR partnership approval.",
    capabilities: all("planned"),
  },
  {
    id: "binance",
    name: "Binance",
    status: "planned",
    authMethod: "User-created API key with trading enabled and withdrawals disabled; IP-whitelisted; stored encrypted.",
    architecture: "REST + WebSocket user-data stream.",
    notes: "Keys with withdrawal permission are rejected at connection time.",
    capabilities: all("planned"),
  },
  {
    id: "bybit",
    name: "Bybit",
    status: "planned",
    authMethod: "API key, trade-only permission, withdrawals disabled.",
    architecture: "REST v5 + WebSocket private streams.",
    notes: "Same key-permission checks as Binance.",
    capabilities: all("planned"),
  },
];

export function supports(platformId: string, op: Operation): boolean {
  const p = INTEGRATIONS.find((x) => x.id === platformId);
  return p?.capabilities[op] === "supported";
}
