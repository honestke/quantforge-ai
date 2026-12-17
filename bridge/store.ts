/**
 * QuantForge MT5 bridge: state for paired terminals, pairing codes and the
 * instruction queue. Pure logic with optional JSON-file persistence, so it can
 * be tested without a network. See docs/MT5_BRIDGE.md.
 */
import { createHash, randomBytes, randomInt } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export interface TerminalRecord {
  id: string;
  userId: string;
  login: string;
  server: string;
  company: string;
  currency: string;
  tokenHash: string;
  createdAt: number;
  revokedAt?: number;
}

export interface Snapshot {
  account: Record<string, unknown>;
  positions: unknown[];
  orders: unknown[];
  tradeAllowed: boolean;
  eaVersion?: string;
  receivedAt: number;
}

export type InstructionKind = "open" | "modify" | "close" | "history";

export interface Ack {
  id: string;
  ok: boolean;
  ticket?: string;
  price?: number;
  error?: string;
  data?: unknown;
}

export interface Instruction {
  id: string;
  terminalId: string;
  kind: InstructionKind;
  clientOrderId?: string;
  symbol?: string;
  side?: "buy" | "sell";
  units?: number;
  orderType?: "market" | "limit" | "stop";
  price?: number;
  stopLoss?: number;
  takeProfit?: number;
  ticket?: string;
  from?: number;
  to?: number;
  createdAt: number;
  expiresAt: number;
  deliveredAt?: number;
  state: "queued" | "delivered" | "acked" | "expired";
  result?: Ack;
}

export type NewInstruction = Omit<Instruction, "id" | "terminalId" | "createdAt" | "expiresAt" | "state" | "deliveredAt" | "result">;

export interface StoreOptions {
  /** JSON file for terminals. Omit to keep everything in memory. */
  dataFile?: string;
  pairingTtlMs: number;
  /** How long an instruction may wait to be executed. */
  instructionTtlMs: number;
  /** Redeliver a delivered-but-unacknowledged instruction after this long. */
  redeliverAfterMs: number;
  /** A terminal with no snapshot for this long is offline. */
  offlineAfterMs: number;
  /** Extra time a delivered instruction gets for its ack to arrive before it is reported as unknown. */
  ackGraceMs: number;
  now: () => number;
}

const DEFAULTS: StoreOptions = {
  pairingTtlMs: 10 * 60_000,
  instructionTtlMs: 15_000,
  redeliverAfterMs: 5_000,
  offlineAfterMs: 10_000,
  ackGraceMs: 10_000,
  now: () => Date.now(),
};

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export class BridgeError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export class BridgeStore {
  readonly opts: StoreOptions;
  private terminals = new Map<string, TerminalRecord>();
  private tokenIndex = new Map<string, string>(); // tokenHash -> terminalId
  private pairings = new Map<string, { userId: string; expiresAt: number }>();
  private snapshots = new Map<string, Snapshot>();
  private instructions = new Map<string, Instruction>();
  private byClientOrderId = new Map<string, string>(); // `${terminalId}:${clientOrderId}` -> instruction id
  private waiters = new Map<string, ((a: Ack) => void)[]>();

  constructor(opts: Partial<StoreOptions> = {}) {
    this.opts = { ...DEFAULTS, ...opts };
    this.load();
  }

  // ---------- pairing & auth ----------

  createPairing(userId: string): { code: string; expiresAt: number } {
    if (!userId) throw new BridgeError(400, "userId is required");
    let code = "";
    for (let i = 0; i < 8; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    const expiresAt = this.opts.now() + this.opts.pairingTtlMs;
    this.pairings.set(code, { userId, expiresAt });
    return { code, expiresAt };
  }

  pair(input: { code: string; login: string; server: string; company: string; currency: string }): { terminalId: string; token: string } {
    const code = String(input.code ?? "").trim().toUpperCase();
    const p = this.pairings.get(code);
    // Single use, whatever the outcome.
    this.pairings.delete(code);
    if (!p || p.expiresAt < this.opts.now()) throw new BridgeError(403, "Pairing code is invalid or expired");
    if (!input.login || !input.server) throw new BridgeError(400, "login and server are required");
    const id = `t_${randomBytes(8).toString("hex")}`;
    const token = randomBytes(32).toString("base64url");
    const rec: TerminalRecord = {
      id,
      userId: p.userId,
      login: String(input.login),
      server: String(input.server),
      company: String(input.company ?? ""),
      currency: String(input.currency ?? ""),
      tokenHash: hashToken(token),
      createdAt: this.opts.now(),
    };
    this.terminals.set(id, rec);
    this.tokenIndex.set(rec.tokenHash, id);
    this.save();
    return { terminalId: id, token };
  }

  /** Returns the terminal for a valid, unrevoked EA token. */
  authenticate(token: string | undefined): TerminalRecord | null {
    if (!token) return null;
    const id = this.tokenIndex.get(hashToken(token));
    const t = id ? this.terminals.get(id) : undefined;
    return t && !t.revokedAt ? t : null;
  }

  revoke(terminalId: string): void {
    const t = this.requireTerminal(terminalId);
    if (t.revokedAt) return;
    t.revokedAt = this.opts.now();
    this.tokenIndex.delete(t.tokenHash);
    for (const ins of this.instructions.values()) {
      if (ins.terminalId === terminalId && (ins.state === "queued" || ins.state === "delivered")) {
        this.finish(ins, { id: ins.id, ok: false, error: "Terminal access was revoked" }, "expired");
      }
    }
    this.save();
  }

  getTerminal(id: string): TerminalRecord | undefined {
    return this.terminals.get(id);
  }

  requireTerminal(id: string): TerminalRecord {
    const t = this.terminals.get(id);
    if (!t) throw new BridgeError(404, "Unknown terminal");
    return t;
  }

  listTerminals(userId?: string) {
    return [...this.terminals.values()]
      .filter((t) => !userId || t.userId === userId)
      .map((t) => this.status(t.id));
  }

  status(id: string) {
    const t = this.requireTerminal(id);
    const s = this.snapshots.get(id);
    return {
      id: t.id,
      userId: t.userId,
      login: t.login,
      server: t.server,
      company: t.company,
      currency: t.currency,
      createdAt: t.createdAt,
      revoked: !!t.revokedAt,
      online: this.isOnline(id),
      lastSync: s?.receivedAt ?? null,
      tradeAllowed: s?.tradeAllowed ?? false,
      eaVersion: s?.eaVersion ?? null,
    };
  }

  isOnline(id: string): boolean {
    const s = this.snapshots.get(id);
    return !!s && this.opts.now() - s.receivedAt <= this.opts.offlineAfterMs;
  }

  // ---------- EA side ----------

  /** Stores a snapshot and returns the instructions to deliver in the response. */
  recordSnapshot(terminalId: string, body: Omit<Snapshot, "receivedAt">): Instruction[] {
    const now = this.opts.now();
    this.snapshots.set(terminalId, { ...body, receivedAt: now });
    this.expireStale();
    const out: Instruction[] = [];
    for (const ins of this.instructions.values()) {
      if (ins.terminalId !== terminalId) continue;
      const due = ins.state === "queued" || (ins.state === "delivered" && ins.expiresAt >= now && now - (ins.deliveredAt ?? 0) >= this.opts.redeliverAfterMs);
      if (!due) continue;
      ins.state = "delivered";
      ins.deliveredAt = now;
      out.push(ins);
    }
    return out.sort((a, b) => a.createdAt - b.createdAt);
  }

  ack(terminalId: string, ack: Ack): void {
    const ins = this.instructions.get(String(ack.id));
    if (!ins || ins.terminalId !== terminalId) throw new BridgeError(404, "Unknown instruction");
    // Duplicate ack from a redelivery. A late ack after expiry still replaces the "unknown" result.
    if (ins.state === "acked") return;
    this.finish(ins, {
      id: ins.id,
      ok: ack.ok === true,
      ticket: ack.ticket ? String(ack.ticket) : undefined,
      price: typeof ack.price === "number" && Number.isFinite(ack.price) && ack.price !== 0 ? ack.price : undefined,
      error: ack.error ? String(ack.error) : undefined,
      data: ack.data,
    }, "acked");
  }

  getSnapshot(terminalId: string): Snapshot | undefined {
    return this.snapshots.get(terminalId);
  }

  // ---------- platform side ----------

  /** Queues an instruction. Repeating a clientOrderId returns the original instruction. */
  enqueue(terminalId: string, req: NewInstruction): Instruction {
    const t = this.requireTerminal(terminalId);
    if (t.revokedAt) throw new BridgeError(410, "Terminal access was revoked");
    if (req.clientOrderId) {
      const existing = this.byClientOrderId.get(`${terminalId}:${req.clientOrderId}`);
      if (existing) return this.instructions.get(existing)!;
    }
    const now = this.opts.now();
    const ins: Instruction = {
      ...req,
      id: `i_${randomBytes(8).toString("hex")}`,
      terminalId,
      createdAt: now,
      expiresAt: now + this.opts.instructionTtlMs,
      state: "queued",
    };
    this.instructions.set(ins.id, ins);
    if (req.clientOrderId) this.byClientOrderId.set(`${terminalId}:${req.clientOrderId}`, ins.id);
    return ins;
  }

  getInstruction(terminalId: string, id: string): Instruction {
    const ins = this.instructions.get(id);
    if (!ins || ins.terminalId !== terminalId) throw new BridgeError(404, "Unknown instruction");
    return ins;
  }

  /** Resolves with the ack, or null if none arrives within timeoutMs. */
  waitFor(id: string, timeoutMs: number): Promise<Ack | null> {
    const ins = this.instructions.get(id);
    if (ins?.result) return Promise.resolve(ins.result);
    return new Promise((resolve) => {
      const done = (a: Ack | null) => {
        clearTimeout(timer);
        resolve(a);
      };
      const timer = setTimeout(() => {
        this.waiters.set(id, (this.waiters.get(id) ?? []).filter((w) => w !== done));
        resolve(null);
      }, timeoutMs);
      this.waiters.set(id, [...(this.waiters.get(id) ?? []), done]);
    });
  }

  /** Marks instructions past their deadline as expired. */
  expireStale(): void {
    const now = this.opts.now();
    for (const ins of this.instructions.values()) {
      const deadline = ins.state === "delivered" ? ins.expiresAt + this.opts.ackGraceMs : ins.expiresAt;
      if ((ins.state === "queued" || ins.state === "delivered") && deadline < now) {
        const error =
          ins.state === "queued"
            ? "Expired before the terminal collected it"
            : "No acknowledgement from the terminal. Check positions before retrying with the same clientOrderId.";
        this.finish(ins, { id: ins.id, ok: false, error }, "expired");
      }
    }
    // Forget finished instructions after an hour; idempotency keys go with them.
    for (const [id, ins] of this.instructions) {
      if ((ins.state === "acked" || ins.state === "expired") && now - ins.createdAt > 3_600_000) {
        this.instructions.delete(id);
        if (ins.clientOrderId) this.byClientOrderId.delete(`${ins.terminalId}:${ins.clientOrderId}`);
      }
    }
  }

  private finish(ins: Instruction, result: Ack, state: "acked" | "expired") {
    ins.state = state;
    ins.result = result;
    for (const w of this.waiters.get(ins.id) ?? []) w(result);
    this.waiters.delete(ins.id);
  }

  // ---------- persistence ----------

  private load() {
    const f = this.opts.dataFile;
    if (!f || !existsSync(f)) return;
    const data = JSON.parse(readFileSync(f, "utf8")) as { terminals: TerminalRecord[] };
    for (const t of data.terminals ?? []) {
      this.terminals.set(t.id, t);
      if (!t.revokedAt) this.tokenIndex.set(t.tokenHash, t.id);
    }
  }

  private save() {
    const f = this.opts.dataFile;
    if (!f) return;
    mkdirSync(dirname(f), { recursive: true });
    const tmp = `${f}.tmp`;
    writeFileSync(tmp, JSON.stringify({ terminals: [...this.terminals.values()] }, null, 2));
    renameSync(tmp, f);
  }
}

// ---------- wire format to the EA ----------

const clean = (v: unknown) => (v === undefined || v === null ? "" : String(v).replace(/[|\r\n]/g, ""));

/**
 * Line format the EA parses (MQL5 has no JSON parser):
 *   OK|<bridge unix seconds>
 *   id|kind|clientOrderId|symbol|side|units|orderType|price|sl|tp|ticket|expiresAtSec|fromMs|toMs
 */
export function encodeInstructions(list: Instruction[], now: number): string {
  const lines = [`OK|${Math.floor(now / 1000)}`];
  for (const i of list) {
    lines.push(
      [i.id, i.kind, i.clientOrderId, i.symbol, i.side, i.units, i.orderType, i.price, i.stopLoss, i.takeProfit, i.ticket, Math.floor(i.expiresAt / 1000), i.from, i.to]
        .map(clean)
        .join("|"),
    );
  }
  return lines.join("\n") + "\n";
}

export const INSTRUCTION_FIELDS = 14;
