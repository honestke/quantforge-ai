import type { AccountInfo, BrokerConnector, OrderRequest, OrderResult, Position } from "./types";

export interface Quote {
  bid: number;
  ask: number;
  time: number;
}

/**
 * Simulated broker. Market orders fill at ask (buy) / bid (sell) plus slippage;
 * stops and targets are evaluated on every quote update.
 */
export class PaperBroker implements BrokerConnector {
  readonly platform = "paper";
  readonly environment = "paper" as const;
  private balance: number;
  private positions = new Map<string, Position>();
  private quotes = new Map<string, Quote>();
  private seen = new Set<string>();
  private seq = 0;
  readonly log: { time: number; event: string }[] = [];

  constructor(
    private readonly accountId: string,
    initialBalance: number,
    private readonly opts: { currency?: string; slippage?: number; leverage?: number } = {},
  ) {
    this.balance = initialBalance;
  }

  setQuote(symbol: string, q: Quote) {
    this.quotes.set(symbol, q);
    for (const p of this.positions.values()) {
      if (p.symbol !== symbol) continue;
      const px = p.side === "buy" ? q.bid : q.ask;
      p.currentPrice = px;
      p.profit = (p.side === "buy" ? 1 : -1) * (px - p.openPrice) * p.units;
      const stopHit = p.stopLoss !== undefined && (p.side === "buy" ? px <= p.stopLoss : px >= p.stopLoss);
      const tpHit = p.takeProfit !== undefined && (p.side === "buy" ? px >= p.takeProfit : px <= p.takeProfit);
      if (stopHit || tpHit) this.settle(p, px, stopHit ? "stop-loss" : "take-profit", q.time);
    }
  }

  async getAccount(): Promise<AccountInfo> {
    const floating = [...this.positions.values()].reduce((a, p) => a + p.profit, 0);
    const margin = [...this.positions.values()].reduce((a, p) => a + (p.openPrice * p.units) / (this.opts.leverage ?? 30), 0);
    const equity = this.balance + floating;
    return {
      accountId: this.accountId,
      broker: "QuantForge Paper",
      platform: "paper",
      type: "paper",
      currency: this.opts.currency ?? "USD",
      balance: this.balance,
      equity,
      margin,
      freeMargin: equity - margin,
    };
  }

  async getPositions(): Promise<Position[]> {
    return [...this.positions.values()].map((p) => ({ ...p }));
  }

  async placeOrder(req: OrderRequest): Promise<OrderResult> {
    if (this.seen.has(req.clientOrderId)) return { ok: false, error: "Duplicate clientOrderId" };
    this.seen.add(req.clientOrderId);
    if (req.type !== "market") return { ok: false, error: "Paper broker currently fills market orders only" };
    const q = this.quotes.get(req.symbol);
    if (!q) return { ok: false, error: `No quote for ${req.symbol}` };
    if (req.units <= 0) return { ok: false, error: "Units must be positive" };
    const slip = this.opts.slippage ?? 0;
    const fill = req.side === "buy" ? q.ask + slip : q.bid - slip;
    const acct = await this.getAccount();
    const needed = (fill * req.units) / (this.opts.leverage ?? 30);
    if (needed > acct.freeMargin) return { ok: false, error: "Insufficient free margin" };
    const id = `P${++this.seq}`;
    this.positions.set(id, {
      id,
      symbol: req.symbol,
      side: req.side,
      units: req.units,
      openPrice: fill,
      currentPrice: fill,
      stopLoss: req.stopLoss,
      takeProfit: req.takeProfit,
      profit: 0,
      openTime: q.time,
    });
    this.log.push({ time: q.time, event: `OPEN ${id} ${req.side} ${req.units} ${req.symbol} @ ${fill.toFixed(5)}` });
    return { ok: true, orderId: id, fillPrice: fill };
  }

  async modifyPosition(id: string, changes: { stopLoss?: number; takeProfit?: number }): Promise<OrderResult> {
    const p = this.positions.get(id);
    if (!p) return { ok: false, error: "Unknown position" };
    Object.assign(p, changes);
    return { ok: true, orderId: id };
  }

  async closePosition(id: string): Promise<OrderResult> {
    const p = this.positions.get(id);
    if (!p) return { ok: false, error: "Unknown position" };
    const q = this.quotes.get(p.symbol)!;
    const px = p.side === "buy" ? q.bid : q.ask;
    this.settle(p, px, "manual", q.time);
    return { ok: true, orderId: id, fillPrice: px };
  }

  private settle(p: Position, px: number, reason: string, time: number) {
    const pnl = (p.side === "buy" ? 1 : -1) * (px - p.openPrice) * p.units;
    this.balance += pnl;
    this.positions.delete(p.id);
    this.log.push({ time, event: `CLOSE ${p.id} (${reason}) @ ${px.toFixed(5)} pnl ${pnl.toFixed(2)}` });
  }
}
