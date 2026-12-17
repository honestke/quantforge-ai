import type { AccountInfo, BrokerConnector, Environment, OrderRequest, OrderResult, Position } from "./types";

/**
 * Server-side client for the QuantForge MT5 bridge (bridge/ in this repo).
 *
 *   MT5 terminal + QuantForge Bridge EA  ⇄  bridge service  ⇄  this client
 *
 * The EA runs in the user's own terminal and polls the bridge over HTTPS.
 * This client never talks to the broker and never handles the broker password.
 * See docs/MT5_BRIDGE.md.
 */
export interface Mt5AccountInfo extends AccountInfo {
  server: string;
  leverage: number;
  hedging: boolean;
  online: boolean;
  tradeAllowed: boolean;
  lastSync: number;
}

export interface Mt5PendingOrder {
  id: string;
  symbol: string;
  type: string;
  units: number;
  lots: number;
  price: number;
  stopLoss: number | null;
  takeProfit: number | null;
  time: number;
  comment: string;
}

export interface Mt5Deal {
  ticket: string;
  positionId: string;
  symbol: string;
  type: string;
  entry: string;
  units: number;
  lots: number;
  price: number;
  profit: number;
  commission: number;
  swap: number;
  magic: number;
  comment: string;
  time: number;
}

export interface TerminalStatus {
  id: string;
  userId: string;
  login: string;
  server: string;
  company: string;
  currency: string;
  revoked: boolean;
  online: boolean;
  lastSync: number | null;
  tradeAllowed: boolean;
  eaVersion: string | null;
}

export class Mt5BridgeError extends Error {}

class BridgeHttp {
  constructor(
    private readonly bridgeUrl = process.env.MT5_BRIDGE_URL,
    private readonly token = process.env.MT5_BRIDGE_TOKEN,
  ) {}

  async call<T>(path: string, init?: RequestInit): Promise<T> {
    if (!this.bridgeUrl || !this.token) {
      throw new Mt5BridgeError("MT5 bridge is not configured (MT5_BRIDGE_URL / MT5_BRIDGE_TOKEN). See docs/MT5_BRIDGE.md.");
    }
    const res = await fetch(`${this.bridgeUrl.replace(/\/+$/, "")}${path}`, {
      ...init,
      headers: { "content-type": "application/json", authorization: `Bearer ${this.token}`, ...init?.headers },
      cache: "no-store",
    });
    const body = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw new Mt5BridgeError(`MT5 bridge ${path}: ${body.error ?? res.status}`);
    return body;
  }
}

/** Pairing and terminal management (platform admin operations). */
export class Mt5Bridge {
  private readonly http: BridgeHttp;
  constructor(bridgeUrl?: string, token?: string) {
    this.http = new BridgeHttp(bridgeUrl ?? process.env.MT5_BRIDGE_URL, token ?? process.env.MT5_BRIDGE_TOKEN);
  }
  /** One-time code the user enters in the EA's InpPairingCode input. Valid for 10 minutes. */
  createPairingCode(userId: string) {
    return this.http.call<{ code: string; expiresAt: number }>("/pairings", { method: "POST", body: JSON.stringify({ userId }) });
  }
  listTerminals(userId?: string) {
    return this.http.call<TerminalStatus[]>(`/terminals${userId ? `?userId=${encodeURIComponent(userId)}` : ""}`);
  }
  /** Revokes the terminal's token immediately; the EA stops on its next sync. */
  revoke(terminalId: string) {
    return this.http.call<{ ok: boolean }>(`/terminals/${encodeURIComponent(terminalId)}`, { method: "DELETE" });
  }
  connector(terminalId: string, environment: Environment) {
    return new Mt5BridgeConnector(terminalId, environment, this.http);
  }
}

export class Mt5BridgeConnector implements BrokerConnector {
  readonly platform = "mt5";
  private readonly base: string;

  constructor(
    terminalId: string,
    readonly environment: Environment,
    private readonly http: BridgeHttp = new BridgeHttp(),
  ) {
    this.base = `/terminals/${encodeURIComponent(terminalId)}`;
  }

  status() {
    return this.http.call<TerminalStatus>(this.base);
  }
  getAccount() {
    return this.http.call<Mt5AccountInfo>(`${this.base}/account`);
  }
  getPositions() {
    return this.http.call<Position[]>(`${this.base}/positions`);
  }
  getPendingOrders() {
    return this.http.call<Mt5PendingOrder[]>(`${this.base}/orders`);
  }
  getHistory(from: number, to: number) {
    return this.http.call<Mt5Deal[]>(`${this.base}/history?from=${from}&to=${to}`);
  }
  placeOrder(req: OrderRequest) {
    return this.http.call<OrderResult>(`${this.base}/orders`, { method: "POST", body: JSON.stringify(req) });
  }
  modifyPosition(id: string, changes: { stopLoss?: number; takeProfit?: number }) {
    return this.http.call<OrderResult>(`${this.base}/positions/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(changes) });
  }
  closePosition(id: string) {
    return this.http.call<OrderResult>(`${this.base}/positions/${encodeURIComponent(id)}`, { method: "DELETE" });
  }
}
