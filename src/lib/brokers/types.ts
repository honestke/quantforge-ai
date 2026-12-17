export type Operation =
  | "account.read"
  | "positions.read"
  | "orders.read"
  | "history.read"
  | "order.place"
  | "order.modify"
  | "position.close"
  | "stream.quotes";

/**
 * Operations no connector may ever expose. Strategy providers and robots
 * cannot move money or change account ownership.
 */
export const FORBIDDEN_OPERATIONS = ["funds.withdraw", "funds.transfer", "account.ownership"] as const;

export type Support = "supported" | "planned" | "not-supported" | "depends-on-broker";

export type Environment = "paper" | "live";

export interface AccountInfo {
  accountId: string;
  broker: string;
  platform: string;
  type: "demo" | "live" | "paper";
  currency: string;
  balance: number;
  equity: number;
  margin: number;
  freeMargin: number;
}

export interface Position {
  id: string;
  symbol: string;
  side: "buy" | "sell";
  units: number;
  openPrice: number;
  currentPrice: number;
  stopLoss?: number;
  takeProfit?: number;
  profit: number;
  openTime: number;
}

export interface OrderRequest {
  symbol: string;
  side: "buy" | "sell";
  units: number;
  type: "market" | "limit" | "stop";
  price?: number;
  stopLoss?: number;
  takeProfit?: number;
  /** Idempotency key so a retried request never opens a duplicate position. */
  clientOrderId: string;
}

export interface OrderResult {
  ok: boolean;
  orderId?: string;
  fillPrice?: number;
  error?: string;
}

export interface BrokerConnector {
  readonly platform: string;
  readonly environment: Environment;
  getAccount(): Promise<AccountInfo>;
  getPositions(): Promise<Position[]>;
  placeOrder(req: OrderRequest): Promise<OrderResult>;
  modifyPosition(id: string, changes: { stopLoss?: number; takeProfit?: number }): Promise<OrderResult>;
  closePosition(id: string): Promise<OrderResult>;
}

export function maskAccountNumber(id: string): string {
  if (id.length <= 4) return "••••";
  return "•".repeat(Math.max(id.length - 4, 4)) + id.slice(-4);
}
