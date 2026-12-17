import type { AccountInfo, BrokerConnector, Environment, OrderRequest, OrderResult, Position } from "./types";

/**
 * Server-side client for the QuantForge MT5 bridge.
 *
 * Architecture (see docs/MT5_BRIDGE.md):
 *   The user's own MT5 terminal runs the QuantForge Bridge EA. The EA keeps an
 *   outbound connection to the bridge service, reports account state and executes
 *   queued instructions. This class talks to the bridge service, never to the
 *   broker directly, and never handles the broker password.
 *
 * The bridge service and EA are not part of this repository yet, so calls fail
 * with a clear error until BRIDGE_URL is configured.
 */
export class Mt5BridgeConnector implements BrokerConnector {
  readonly platform = "mt5";

  constructor(
    private readonly terminalId: string,
    readonly environment: Environment,
    private readonly bridgeUrl = process.env.MT5_BRIDGE_URL,
    private readonly token = process.env.MT5_BRIDGE_TOKEN,
  ) {}

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    if (!this.bridgeUrl || !this.token) {
      throw new Error("MT5 bridge is not configured (MT5_BRIDGE_URL / MT5_BRIDGE_TOKEN). See docs/MT5_BRIDGE.md.");
    }
    const res = await fetch(`${this.bridgeUrl}/terminals/${encodeURIComponent(this.terminalId)}${path}`, {
      ...init,
      headers: { "content-type": "application/json", authorization: `Bearer ${this.token}`, ...init?.headers },
    });
    if (!res.ok) throw new Error(`MT5 bridge ${path} failed: ${res.status}`);
    return res.json() as Promise<T>;
  }

  getAccount() {
    return this.call<AccountInfo>("/account");
  }
  getPositions() {
    return this.call<Position[]>("/positions");
  }
  placeOrder(req: OrderRequest) {
    return this.call<OrderResult>("/orders", { method: "POST", body: JSON.stringify(req) });
  }
  modifyPosition(id: string, changes: { stopLoss?: number; takeProfit?: number }) {
    return this.call<OrderResult>(`/positions/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(changes) });
  }
  closePosition(id: string) {
    return this.call<OrderResult>(`/positions/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
}
