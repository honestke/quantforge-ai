/**
 * HTTP API of the QuantForge MT5 bridge.
 *
 * Two kinds of caller:
 *  - The QuantForge platform, with the admin token (BRIDGE_ADMIN_TOKEN).
 *  - Bridge EAs, each with its own per-terminal token issued at pairing.
 *
 * Run behind a TLS-terminating reverse proxy; MT5 must reach it over HTTPS.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { timingSafeEqual } from "node:crypto";
import { BridgeError, BridgeStore, encodeInstructions, hashToken, type Ack, type NewInstruction } from "./store.ts";

export interface BridgeServerOptions {
  adminToken: string;
  store: BridgeStore;
  /** How long POST /orders etc. wait for the EA's ack before answering. */
  ackTimeoutMs?: number;
  maxBodyBytes?: number;
}

const SYMBOL = /^[A-Za-z0-9._#-]{1,32}$/;
const CLIENT_ID = /^[A-Za-z0-9_-]{1,24}$/;
const TICKET = /^\d{1,20}$/;

export function createBridgeServer(o: BridgeServerOptions): Server {
  if (!o.adminToken || o.adminToken.length < 24) throw new Error("adminToken must be at least 24 characters");
  const adminHash = Buffer.from(hashToken(o.adminToken), "hex");
  const ackTimeout = o.ackTimeoutMs ?? 20_000;
  const maxBody = o.maxBodyBytes ?? 1_000_000;
  const { store } = o;

  const isAdmin = (req: IncomingMessage) => {
    const tok = bearer(req);
    if (!tok) return false;
    return timingSafeEqual(Buffer.from(hashToken(tok), "hex"), adminHash);
  };

  return createServer((req, res) => {
    handle(req, res).catch((err: unknown) => {
      if (err instanceof BridgeError) return json(res, err.status, { error: err.message });
      if (err instanceof SyntaxError) return json(res, 400, { error: "Invalid JSON" });
      console.error("bridge error", err);
      json(res, 500, { error: "Internal error" });
    });
  });

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? "/", "http://bridge");
    const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    const method = req.method ?? "GET";

    if (method === "GET" && url.pathname === "/health") return json(res, 200, { ok: true });

    // ---------------- EA endpoints ----------------
    if (parts[0] === "ea") {
      if (method !== "POST") return json(res, 405, { error: "Method not allowed" });
      const body = await readJson(req, maxBody);
      if (parts[1] === "pair") {
        return json(res, 200, store.pair(body as Parameters<BridgeStore["pair"]>[0]));
      }
      const terminal = store.authenticate(bearer(req));
      if (!terminal) return json(res, 401, { error: "Invalid or revoked terminal token" });
      if (parts[1] === "snapshot") {
        const b = body as Record<string, unknown>;
        if (!isObject(b.account) || !Array.isArray(b.positions) || !Array.isArray(b.orders)) {
          throw new BridgeError(400, "account, positions and orders are required");
        }
        const due = store.recordSnapshot(terminal.id, {
          account: b.account,
          positions: b.positions,
          orders: b.orders,
          tradeAllowed: b.tradeAllowed === true,
          eaVersion: typeof b.eaVersion === "string" ? b.eaVersion : undefined,
        });
        res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
        return res.end(encodeInstructions(due, store.opts.now()));
      }
      if (parts[1] === "ack") {
        store.ack(terminal.id, body as Ack);
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: "Not found" });
    }

    // ---------------- platform endpoints ----------------
    if (!isAdmin(req)) return json(res, 401, { error: "Unauthorised" });

    if (parts[0] === "pairings" && method === "POST" && parts.length === 1) {
      const body = (await readJson(req, maxBody)) as { userId?: string };
      return json(res, 201, store.createPairing(String(body.userId ?? "")));
    }

    if (parts[0] !== "terminals") return json(res, 404, { error: "Not found" });
    if (parts.length === 1 && method === "GET") return json(res, 200, store.listTerminals(url.searchParams.get("userId") ?? undefined));

    const id = parts[1];
    store.requireTerminal(id);
    const sub = parts[2];

    if (!sub) {
      if (method === "GET") return json(res, 200, store.status(id));
      if (method === "DELETE") {
        store.revoke(id);
        return json(res, 200, { ok: true });
      }
    }

    const snap = () => {
      const s = store.getSnapshot(id);
      if (!s) throw new BridgeError(409, "No data from this terminal yet. Is the EA running?");
      return s;
    };

    if (sub === "account" && method === "GET") {
      const s = snap();
      return json(res, 200, { ...s.account, online: store.isOnline(id), tradeAllowed: s.tradeAllowed, lastSync: s.receivedAt });
    }
    if (sub === "positions" && method === "GET" && parts.length === 3) return json(res, 200, snap().positions);
    if (sub === "orders" && method === "GET") return json(res, 200, snap().orders);

    if (sub === "instructions" && method === "GET" && parts[3]) {
      const ins = store.getInstruction(id, parts[3]);
      return json(res, 200, { id: ins.id, state: ins.state, result: ins.result ?? null });
    }

    if (sub === "history" && method === "GET") {
      const from = Number(url.searchParams.get("from"));
      const to = Number(url.searchParams.get("to") ?? store.opts.now());
      if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to) throw new BridgeError(400, "from and to (epoch ms) are required");
      const r = await execute(id, { kind: "history", from, to });
      if (!r.ok) return json(res, 502, { error: r.error });
      return json(res, 200, r.data ?? []);
    }

    if (sub === "orders" && method === "POST") {
      const b = (await readJson(req, maxBody)) as Record<string, unknown>;
      const ins: NewInstruction = {
        kind: "open",
        clientOrderId: str(b.clientOrderId, CLIENT_ID, "clientOrderId (1-24 chars: letters, digits, _ -)"),
        symbol: str(b.symbol, SYMBOL, "symbol"),
        side: oneOf(b.side, ["buy", "sell"] as const, "side"),
        units: positive(b.units, "units"),
        orderType: oneOf(b.type ?? "market", ["market", "limit", "stop"] as const, "type"),
        price: optNum(b.price, "price"),
        stopLoss: optNum(b.stopLoss, "stopLoss"),
        takeProfit: optNum(b.takeProfit, "takeProfit"),
      };
      if (ins.orderType !== "market" && ins.price === undefined) throw new BridgeError(400, "price is required for limit and stop orders");
      return json(res, 200, toOrderResult(await execute(id, ins)));
    }

    if (sub === "positions" && parts[3]) {
      const ticket = str(parts[3], TICKET, "ticket");
      if (method === "PATCH") {
        const b = (await readJson(req, maxBody)) as Record<string, unknown>;
        const ins: NewInstruction = { kind: "modify", ticket, stopLoss: optNum(b.stopLoss, "stopLoss"), takeProfit: optNum(b.takeProfit, "takeProfit") };
        if (ins.stopLoss === undefined && ins.takeProfit === undefined) throw new BridgeError(400, "stopLoss or takeProfit is required");
        return json(res, 200, toOrderResult(await execute(id, ins)));
      }
      if (method === "DELETE") return json(res, 200, toOrderResult(await execute(id, { kind: "close", ticket })));
    }

    return json(res, 404, { error: "Not found" });
  }

  /** Queue an instruction and wait for the EA. Trading outcomes are HTTP 200 with ok:false. */
  async function execute(id: string, ins: NewInstruction): Promise<Ack> {
    const t = store.requireTerminal(id);
    if (t.revokedAt) return { id: "", ok: false, error: "Terminal access was revoked" };
    if (!store.isOnline(id)) return { id: "", ok: false, error: "Terminal is offline" };
    const s = store.getSnapshot(id);
    if (ins.kind !== "history" && !s?.tradeAllowed) {
      return { id: "", ok: false, error: "Trading is disabled in the terminal (AutoTrading off, EA trading disabled, or the account is read-only)" };
    }
    const queued = store.enqueue(id, ins);
    const ack = await store.waitFor(queued.id, ackTimeout);
    return ack ?? { id: queued.id, ok: false, error: `Still pending; poll /terminals/${id}/instructions/${queued.id}` };
  }
}

// ---------- helpers ----------

function toOrderResult(a: Ack) {
  return { ok: a.ok, orderId: a.ticket, fillPrice: a.price, error: a.error, instructionId: a.id || undefined };
}

function bearer(req: IncomingMessage): string | undefined {
  const h = req.headers.authorization;
  return h?.startsWith("Bearer ") ? h.slice(7).trim() : undefined;
}

function json(res: ServerResponse, status: number, body: unknown) {
  if (res.headersSent) return;
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage, max: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > max) throw new BridgeError(413, "Body too large");
    chunks.push(c as Buffer);
  }
  const text = Buffer.concat(chunks).toString("utf8").replace(/\0+$/, "");
  return text ? JSON.parse(text) : {};
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function str(v: unknown, re: RegExp, name: string): string {
  if (typeof v !== "string" || !re.test(v)) throw new BridgeError(400, `Invalid ${name}`);
  return v;
}
function oneOf<T extends string>(v: unknown, opts: readonly T[], name: string): T {
  if (!opts.includes(v as T)) throw new BridgeError(400, `Invalid ${name}`);
  return v as T;
}
function positive(v: unknown, name: string): number {
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) throw new BridgeError(400, `Invalid ${name}`);
  return v;
}
function optNum(v: unknown, name: string): number | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) throw new BridgeError(400, `Invalid ${name}`);
  return v;
}
