import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBridgeServer } from "../bridge/server";
import { BridgeStore, INSTRUCTION_FIELDS } from "../bridge/store";
import { Mt5Bridge } from "../src/lib/brokers/mt5-bridge";

const ADMIN = "test-admin-token-0123456789abcdef";

/**
 * Simulates the MQL5 EA over HTTP: same endpoints, same line format, same
 * execution rules (ack cache, comment-based dedupe, lots conversion).
 */
class FakeEA {
  token = "";
  positions: { id: string; symbol: string; side: string; units: number; openPrice: number; comment: string; stopLoss: number | null; takeProfit: number | null }[] = [];
  acks = new Map<string, unknown>();
  executed = 0;
  tradeAllowed = true;
  private nextTicket = 1000;
  constructor(private base: string) {}

  async post(path: string, body: unknown, auth = true) {
    return fetch(this.base + path, {
      method: "POST",
      headers: { "content-type": "application/json", ...(auth ? { authorization: `Bearer ${this.token}` } : {}) },
      body: JSON.stringify(body),
    });
  }

  async pair(code: string) {
    const r = await this.post("/ea/pair", { code, login: "50123456", server: "Demo-Server", company: "Demo Broker Ltd", currency: "USD" }, false);
    if (r.ok) this.token = ((await r.json()) as { token: string }).token;
    return r.status;
  }

  /** One timer tick: snapshot, then execute and ack every instruction. Returns how many lines arrived. */
  async tick(opts: { dropAcks?: boolean } = {}) {
    const r = await this.post("/ea/snapshot", {
      account: { accountId: "50123456", broker: "Demo Broker Ltd", server: "Demo-Server", platform: "mt5", type: "demo", currency: "USD", balance: 10000, equity: 10012.5, margin: 120, freeMargin: 9892.5, leverage: 100, hedging: true },
      positions: this.positions,
      orders: [],
      tradeAllowed: this.tradeAllowed,
      eaVersion: "1.00",
    });
    if (r.status !== 200) return { status: r.status, lines: 0 };
    const text = await r.text();
    const lines = text.split("\n").filter(Boolean);
    expect(lines[0]).toMatch(/^OK\|\d+$/);
    for (const line of lines.slice(1)) {
      const f = line.split("|");
      expect(f).toHaveLength(INSTRUCTION_FIELDS);
      const ack = this.acks.get(f[0]) ?? this.execute(f);
      this.acks.set(f[0], ack);
      if (!opts.dropAcks) await this.post("/ea/ack", ack);
    }
    return { status: 200, lines: lines.length - 1 };
  }

  private execute(f: string[]) {
    const [id, kind, clientOrderId, symbol, side, units, , , sl, tp, ticket, , from, to] = f;
    if (kind === "history") return { id, ok: true, data: [{ ticket: "1", from: Number(from), to: Number(to) }] };
    if (kind === "open") {
      const comment = `QF:${clientOrderId}`;
      const dup = this.positions.find((p) => p.comment === comment);
      if (dup) return { id, ok: true, ticket: dup.id };
      const lots = Math.floor(Number(units) / 100_000 / 0.01 + 1e-9) * 0.01;
      if (lots < 0.01) return { id, ok: false, error: "below minimum volume" };
      this.executed++;
      const t = String(this.nextTicket++);
      this.positions.push({ id: t, symbol, side, units: lots * 100_000, openPrice: 1.1, comment, stopLoss: sl ? Number(sl) : null, takeProfit: tp ? Number(tp) : null });
      return { id, ok: true, ticket: t, price: 1.1 };
    }
    const p = this.positions.find((x) => x.id === ticket);
    if (!p) return { id, ok: false, error: `Position ${ticket} not found` };
    if (kind === "modify") {
      if (sl) p.stopLoss = Number(sl);
      if (tp) p.takeProfit = Number(tp);
      return { id, ok: true, ticket };
    }
    this.positions = this.positions.filter((x) => x !== p);
    return { id, ok: true, ticket, price: 1.1005 };
  }
}

let server: Server;
let base: string;
let store: BridgeStore;
let dir: string;
let ea: FakeEA;
let bridge: Mt5Bridge;

async function start(storeOpts: ConstructorParameters<typeof BridgeStore>[0] = {}, ackTimeoutMs = 2_000) {
  store = new BridgeStore({ dataFile: join(dir, "bridge.json"), ...storeOpts });
  server = createBridgeServer({ adminToken: ADMIN, store, ackTimeoutMs });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  ea = new FakeEA(base);
  bridge = new Mt5Bridge(base, ADMIN);
}

/** Keeps the fake EA polling, like the real EA's timer, until the promise settles. */
async function withEA<T>(p: Promise<T>, opts: { dropAcks?: boolean } = {}): Promise<T> {
  let done = false;
  const loop = (async () => {
    while (!done) {
      await ea.tick(opts);
      await new Promise((r) => setTimeout(r, 20));
    }
  })();
  try {
    return await p;
  } finally {
    done = true;
    await loop;
  }
}

async function paired() {
  const { code } = await bridge.createPairingCode("user-1");
  expect(await ea.pair(code)).toBe(200);
  await ea.tick();
  const [t] = await bridge.listTerminals("user-1");
  return bridge.connector(t.id, "paper");
}

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "qf-bridge-"));
  await start();
});
afterEach(async () => {
  await new Promise((r) => server.close(r));
  rmSync(dir, { recursive: true, force: true });
});

describe("MT5 bridge", () => {
  it("rejects missing or wrong credentials", async () => {
    expect((await fetch(`${base}/terminals`)).status).toBe(401);
    expect((await fetch(`${base}/terminals`, { headers: { authorization: "Bearer nope" } })).status).toBe(401);
    ea.token = "forged";
    expect((await ea.tick()).status).toBe(401);
  });

  it("pairs once with a single-use code and never stores the token in clear", async () => {
    const { code } = await bridge.createPairingCode("user-1");
    expect(code).toMatch(/^[A-Z2-9]{8}$/);
    expect(await ea.pair(code)).toBe(200);
    expect(await new FakeEA(base).pair(code)).toBe(403);
    const file = readFileSync(join(dir, "bridge.json"), "utf8");
    expect(file).not.toContain(ea.token);
    expect(file).toContain("50123456");
  });

  it("serves account and positions from the EA snapshot", async () => {
    const mt5 = await paired();
    const acct = await mt5.getAccount();
    expect(acct.equity).toBe(10012.5);
    expect(acct.online).toBe(true);
    expect(acct.tradeAllowed).toBe(true);
    expect(await mt5.getPositions()).toEqual([]);
  });

  it("places, modifies and closes a position through the EA", async () => {
    const mt5 = await paired();
    const open = await withEA(mt5.placeOrder({ symbol: "EURUSD", side: "buy", units: 25_000, type: "market", stopLoss: 1.095, takeProfit: 1.11, clientOrderId: "ord-1" }));
    expect(open).toMatchObject({ ok: true, orderId: "1000", fillPrice: 1.1 });
    await ea.tick();
    const [pos] = await mt5.getPositions();
    expect(pos).toMatchObject({ id: "1000", symbol: "EURUSD", units: 25_000, stopLoss: 1.095 });

    expect(await withEA(mt5.modifyPosition("1000", { stopLoss: 1.098 }))).toMatchObject({ ok: true });
    expect(ea.positions[0].stopLoss).toBe(1.098);
    expect(ea.positions[0].takeProfit).toBe(1.11); // untouched

    expect(await withEA(mt5.closePosition("1000"))).toMatchObject({ ok: true, fillPrice: 1.1005 });
    expect(ea.positions).toHaveLength(0);
  });

  it("is idempotent: a repeated clientOrderId never opens a second position", async () => {
    const mt5 = await paired();
    const req = { symbol: "EURUSD", side: "buy" as const, units: 10_000, type: "market" as const, clientOrderId: "same-id" };
    const a = await withEA(mt5.placeOrder(req));
    const b = await withEA(mt5.placeOrder(req));
    expect(a.orderId).toBe(b.orderId);
    expect(ea.executed).toBe(1);
  });

  it("redelivers when an ack is lost, and the EA answers from its cache instead of trading twice", async () => {
    await new Promise((r) => server.close(r));
    await start({ redeliverAfterMs: 50, instructionTtlMs: 5_000 }, 3_000);
    const mt5 = await paired();
    const pending = mt5.placeOrder({ symbol: "EURUSD", side: "sell", units: 10_000, type: "market", clientOrderId: "lost-ack" });
    await new Promise((r) => setTimeout(r, 30));
    await ea.tick({ dropAcks: true }); // executes, ack lost
    await new Promise((r) => setTimeout(r, 80));
    const res = await withEA(pending); // redelivered, cached ack sent
    expect(res.ok).toBe(true);
    expect(ea.executed).toBe(1);
  });

  it("refuses to trade when the terminal is offline or trading is disabled", async () => {
    await new Promise((r) => server.close(r));
    let now = 1_000_000;
    await start({ now: () => now });
    const mt5 = await paired();
    ea.tradeAllowed = false;
    await ea.tick();
    expect(await mt5.placeOrder({ symbol: "EURUSD", side: "buy", units: 10_000, type: "market", clientOrderId: "x1" })).toMatchObject({ ok: false, error: expect.stringContaining("disabled") });
    now += 60_000;
    expect(await mt5.placeOrder({ symbol: "EURUSD", side: "buy", units: 10_000, type: "market", clientOrderId: "x2" })).toMatchObject({ ok: false, error: "Terminal is offline" });
    expect((await mt5.getAccount()).online).toBe(false);
  });

  it("expires instructions the terminal never collected", async () => {
    await new Promise((r) => server.close(r));
    await start({ instructionTtlMs: 100 }, 1_000);
    const mt5 = await paired();
    const res = await mt5.placeOrder({ symbol: "EURUSD", side: "buy", units: 10_000, type: "market", clientOrderId: "late" });
    // No EA tick ran, so the wait times out; the instruction then expires undelivered.
    expect(res.ok).toBe(false);
    await new Promise((r) => setTimeout(r, 150));
    store.expireStale();
    const { lines } = await ea.tick();
    expect(lines).toBe(0);
  });

  it("validates orders before queueing them", async () => {
    const mt5 = await paired();
    await expect(mt5.placeOrder({ symbol: "EUR|USD", side: "buy", units: 1, type: "market", clientOrderId: "a" })).rejects.toThrow(/symbol/);
    await expect(mt5.placeOrder({ symbol: "EURUSD", side: "buy", units: -5, type: "market", clientOrderId: "a" })).rejects.toThrow(/units/);
    await expect(mt5.placeOrder({ symbol: "EURUSD", side: "buy", units: 1, type: "limit", clientOrderId: "a" })).rejects.toThrow(/price/);
    await expect(mt5.placeOrder({ symbol: "EURUSD", side: "buy", units: 1, type: "market", clientOrderId: "has spaces" })).rejects.toThrow(/clientOrderId/);
  });

  it("fetches history through the EA", async () => {
    const mt5 = await paired();
    const deals = await withEA(mt5.getHistory(1_000, 2_000));
    expect(deals).toEqual([{ ticket: "1", from: 1_000, to: 2_000 }]);
  });

  it("revocation stops the EA immediately and survives a restart", async () => {
    const mt5 = await paired();
    const [t] = await bridge.listTerminals();
    await bridge.revoke(t.id);
    expect((await ea.tick()).status).toBe(401);
    expect((await mt5.placeOrder({ symbol: "EURUSD", side: "buy", units: 10_000, type: "market", clientOrderId: "r" })).ok).toBe(false);
    const reloaded = new BridgeStore({ dataFile: join(dir, "bridge.json") });
    expect(reloaded.authenticate(ea.token)).toBeNull();
    expect(reloaded.getTerminal(t.id)?.revokedAt).toBeDefined();
  });

  it("keeps working tokens across a restart", async () => {
    await paired();
    const reloaded = new BridgeStore({ dataFile: join(dir, "bridge.json") });
    expect(reloaded.authenticate(ea.token)?.login).toBe("50123456");
  });
});
