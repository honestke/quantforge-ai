"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { fmt } from "@/components/ui";
import { BINANCE_INTERVALS, BINANCE_SYMBOLS, intervalMs, type BinanceInterval } from "@/lib/market/binance";
import type { Bar } from "@/lib/market/data";
import {
  DEFAULT_SETTINGS,
  ReplayError,
  annotateTrade,
  closePosition,
  equity,
  fillPrice,
  journalStats,
  modifyPosition,
  newSession,
  placeOrder,
  step,
  unitsForRisk,
  unrealized,
  type Side,
} from "@/lib/replay/session";
import { deleteSession, loadSessions, newSessionId, saveSession, type SavedSession } from "@/lib/replay/storage";
import { DRAWING_TOOLS, MAIN_INDICATORS, SUB_INDICATORS, createChartHandle, precisionFor, type ChartHandle } from "./kchart";

const CONTEXT_BARS = 300;
const MAX_AHEAD = 2000;
const SPEEDS = [1, 2, 5, 10, 20];

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");
const toInput = (ms: number) => new Date(ms).toISOString().slice(0, 16);

async function fetchBars(symbol: string, interval: string, bars: number, end?: number): Promise<Bar[]> {
  const q = new URLSearchParams({ symbol, interval, bars: String(bars) });
  if (end !== undefined) q.set("end", String(end));
  const res = await fetch(`/api/market/klines?${q}`);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json.bars as Bar[];
}

export function ChartWorkspace() {
  const elRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<ChartHandle | null>(null);
  const barsRef = useRef<Bar[]>([]);
  const shownRef = useRef(-1);
  const sessionRef = useRef<SavedSession | null>(null);

  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setIntervalName] = useState<BinanceInterval>("1h");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastPrice, setLastPrice] = useState<number | null>(null);
  const [bars, setBars] = useState<Bar[]>([]);

  const [indicators, setIndicators] = useState<string[]>(["VOL"]);
  const [magnet, setMagnet] = useState(false);

  const [session, setSession] = useState<SavedSession | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [startInput, setStartInput] = useState("");
  const [balanceInput, setBalanceInput] = useState(String(DEFAULT_SETTINGS.startingBalance));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [saved, setSaved] = useState<SavedSession[]>([]);

  const [side, setSide] = useState<Side>(1);
  const [sizeMode, setSizeMode] = useState<"risk" | "units">("risk");
  const [units, setUnits] = useState("0.1");
  const [riskPct, setRiskPct] = useState("1");
  const [stop, setStop] = useState("");
  const [target, setTarget] = useState("");
  const [ticketMsg, setTicketMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<"positions" | "history" | "stats">("positions");
  const [ticketOpen, setTicketOpen] = useState(false);

  // ---- chart lifecycle ------------------------------------------------------

  const loadChart = useCallback(async (sym: string, iv: BinanceInterval) => {
    setLoading(true);
    setError(null);
    try {
      const bars = await fetchBars(sym, iv, 1500);
      barsRef.current = bars;
      setBars(bars);
      shownRef.current = bars.length - 1;
      handleRef.current?.setData(sym, iv, bars);
      handleRef.current?.drawTrades([], []);
      setLastPrice(bars[bars.length - 1]?.close ?? null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const el = elRef.current;
    if (!el) return;
    createChartHandle(el).then((h) => {
      if (cancelled) return h.dispose();
      handleRef.current = h;
      h.toggleIndicator("VOL", false, true);
      loadChart("BTCUSDT", "1h");
    });
    return () => {
      cancelled = true;
      handleRef.current?.dispose();
      handleRef.current = null;
    };
  }, [loadChart]);

  // Keep the chart in step with the replay cursor and trades.
  useEffect(() => {
    sessionRef.current = session;
    const h = handleRef.current;
    if (!h || !session) return;
    const bars = barsRef.current;
    const c = session.state.cursor;
    if (shownRef.current < 0 || c < shownRef.current) {
      h.setData(session.symbol, session.interval, bars.slice(0, c + 1));
    } else {
      for (let i = shownRef.current + 1; i <= c; i++) h.append(bars[i]);
    }
    shownRef.current = c;
    h.drawTrades(session.state.positions, session.state.trades);
    saveSession(session);
  }, [session]);

  // ---- replay -------------------------------------------------------------

  const update = (fn: (s: SavedSession) => SavedSession) => setSession((prev) => (prev ? fn(prev) : prev));

  const advance = useCallback(() => {
    const s = sessionRef.current;
    if (!s || s.state.cursor >= barsRef.current.length - 1) {
      setPlaying(false);
      return;
    }
    setSession((prev) => (prev ? { ...prev, state: step(prev.state, barsRef.current), updatedAt: Date.now() } : prev));
  }, []);

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(advance, 1000 / speed);
    return () => window.clearInterval(t);
  }, [playing, speed, advance]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (!sessionRef.current || tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.code === "ArrowRight" && e.shiftKey) {
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance]);

  const openSetup = () => {
    const iv = intervalMs(interval);
    setStartInput(toInput(Math.floor((Date.now() - 300 * iv) / iv) * iv));
    setSetupOpen(true);
  };

  const startReplay = async () => {
    const start = Date.parse(`${startInput}:00Z`);
    const bal = Number(balanceInput);
    if (!Number.isFinite(start)) return setError("Pick a start date");
    if (!(bal >= 100)) return setError("Starting balance must be at least 100");
    const iv = intervalMs(interval);
    const lastClosed = Math.floor(Date.now() / iv) * iv - iv;
    if (start >= lastClosed) return setError("Pick a start date in the past");
    const end = Math.min(start + MAX_AHEAD * iv, lastClosed);
    const ahead = Math.max(1, Math.floor((end - start) / iv));
    setLoading(true);
    setError(null);
    setPlaying(false);
    try {
      const bars = await fetchBars(symbol, interval, Math.min(5000, CONTEXT_BARS + ahead), end + iv);
      const cursor = Math.max(0, bars.findLastIndex((b) => b.time < start));
      barsRef.current = bars;
      setBars(bars);
      shownRef.current = -1;
      const now = Date.now();
      setSession({
        id: newSessionId(),
        name: `${symbol} ${interval} from ${iso(bars[cursor + 1]?.time ?? start).slice(0, 10)}`,
        symbol,
        interval,
        startTime: bars[cursor + 1]?.time ?? start,
        end: end + iv,
        count: Math.min(5000, CONTEXT_BARS + ahead),
        state: newSession(symbol, interval, cursor, { ...DEFAULT_SETTINGS, startingBalance: bal }),
        createdAt: now,
        updatedAt: now,
      });
      setSetupOpen(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const resume = async (s: SavedSession) => {
    setLoading(true);
    setError(null);
    setPlaying(false);
    try {
      const bars = await fetchBars(s.symbol, s.interval, s.count, s.end);
      barsRef.current = bars;
      setBars(bars);
      shownRef.current = -1;
      setSymbol(s.symbol);
      setIntervalName(s.interval as BinanceInterval);
      setSession({ ...s, state: { ...s.state, cursor: Math.min(s.state.cursor, bars.length - 1) } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const exitReplay = () => {
    setPlaying(false);
    setSession(null);
    loadChart(symbol, interval);
  };

  // ---- derived ------------------------------------------------------------

  const st = session?.state;
  const cur = st ? bars[st.cursor] : null;
  const price = cur?.close ?? lastPrice ?? 0;
  const dp = precisionFor(price || 1);
  const eq = st ? equity(st, bars) : 0;
  const openPnl = st ? unrealized(st, bars) : 0;
  const stats = st ? journalStats(st.trades, st.settings.startingBalance) : null;
  const progress = st ? (st.cursor + 1) / bars.length : 0;

  const stopNum = stop ? Number(stop) : undefined;
  const targetNum = target ? Number(target) : undefined;
  const ticketUnits = sizeMode === "units" ? Number(units) : stopNum && st ? unitsForRisk(eq, Number(riskPct), fillPrice(price, side, st.settings.spreadRate), stopNum, st.settings.feeRate) : 0;

  const submit = () => {
    if (!st) return;
    try {
      if (sizeMode === "risk" && !stopNum) throw new ReplayError("Risk sizing needs a stop-loss");
      const next = placeOrder(st, bars, { side, units: ticketUnits, stop: stopNum, target: targetNum });
      update((s) => ({ ...s, state: next, updatedAt: Date.now() }));
      setTicketMsg(null);
    } catch (e) {
      setTicketMsg(e instanceof ReplayError ? e.message : "Order failed");
    }
  };

  const setRR = (r: number) => {
    if (!stopNum) return setTicketMsg("Set a stop-loss first");
    const risk = Math.abs(price - stopNum);
    setTarget((price + side * risk * r).toFixed(dp));
  };

  const leaveReplayOk = () => !session || window.confirm("End this replay? It stays saved under Sessions, so you can resume it later.");
  const changeSymbol = (sym: string) => {
    if (!leaveReplayOk()) return;
    setSymbol(sym);
    if (session) setSession(null);
    setPlaying(false);
    loadChart(sym, interval);
  };
  const changeInterval = (iv: BinanceInterval) => {
    if (iv === interval || !leaveReplayOk()) return;
    setIntervalName(iv);
    if (session) setSession(null);
    setPlaying(false);
    loadChart(symbol, iv);
  };

  const toggleIndicator = (name: string, main: boolean) => {
    const on = !indicators.includes(name);
    handleRef.current?.toggleIndicator(name, main, on);
    setIndicators((list) => (on ? [...list, name] : list.filter((n) => n !== name)));
  };

  // ---- render -------------------------------------------------------------

  return (
    <div className="-mx-4 -my-6 flex h-[calc(100dvh-88px)] flex-col sm:-mx-6 md:h-dvh lg:-mx-10">
      {/* Top bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-panel px-3 py-2 text-xs">
        <select value={symbol} onChange={(e) => changeSymbol(e.target.value)} className="font-medium" aria-label="Market">
          {BINANCE_SYMBOLS.map((s) => <option key={s.symbol} value={s.symbol}>{s.symbol}</option>)}
        </select>
        <div className="flex overflow-hidden rounded-md border border-line">
          {BINANCE_INTERVALS.map((iv) => (
            <button key={iv} onClick={() => changeInterval(iv)} className={`px-2 py-1 ${iv === interval ? "bg-accent/20 text-accent" : "text-muted hover:text-text"}`}>{iv}</button>
          ))}
        </div>
        <details className="relative">
          <summary className="cursor-pointer list-none rounded-md border border-line px-2 py-1 text-muted hover:text-text">Indicators ({indicators.length})</summary>
          <div className="absolute left-0 z-30 mt-1 max-h-80 w-56 overflow-auto rounded-md border border-line bg-panel p-2 shadow-xl">
            <div className="mb-1 text-[10px] uppercase tracking-wide text-muted">On price</div>
            {MAIN_INDICATORS.map((n) => (
              <label key={n} className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={indicators.includes(n)} onChange={() => toggleIndicator(n, true)} />{n}</label>
            ))}
            <div className="mb-1 mt-2 text-[10px] uppercase tracking-wide text-muted">Separate pane</div>
            {SUB_INDICATORS.map((n) => (
              <label key={n} className="flex items-center gap-2 py-0.5"><input type="checkbox" checked={indicators.includes(n)} onChange={() => toggleIndicator(n, false)} />{n}</label>
            ))}
          </div>
        </details>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {!session && (
            <>
              <details className="relative" onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && setSaved(loadSessions())}>
                <summary className="cursor-pointer list-none rounded-md border border-line px-2 py-1 text-muted hover:text-text">Sessions</summary>
                <div className="absolute right-0 z-30 mt-1 w-72 rounded-md border border-line bg-panel p-2 shadow-xl">
                  {saved.length === 0 && <p className="p-2 text-muted">No saved sessions yet.</p>}
                  {saved.slice(0, 12).map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-2 rounded px-2 py-1.5 hover:bg-panel-2">
                      <button className="min-w-0 flex-1 truncate text-left" onClick={() => resume(s)}>
                        {s.name}
                        <span className="block text-[10px] text-muted">{s.state.trades.length} trades · {fmt.money(s.state.balance)}</span>
                      </button>
                      <button className="text-muted hover:text-bad" title="Delete" onClick={() => { if (confirm("Delete this session?")) { deleteSession(s.id); setSaved(loadSessions()); } }}>✕</button>
                    </div>
                  ))}
                  <Link href="/journal" className="mt-1 block px-2 py-1 text-accent-2">Open journal →</Link>
                </div>
              </details>
              <button onClick={openSetup} className="rounded-md bg-accent px-3 py-1 font-medium text-bg">▶ Replay</button>
            </>
          )}
          {session && (
            <>
              <span className="hidden text-muted sm:inline">{session.name}</span>
              <button onClick={exitReplay} className="rounded-md border border-line px-2 py-1 text-muted hover:text-text">Exit replay</button>
            </>
          )}
        </div>
      </div>

      {/* Replay setup */}
      {setupOpen && !session && (
        <div className="flex flex-wrap items-end gap-3 border-b border-line bg-panel-2 px-3 py-3 text-xs">
          <label className="text-muted">Start from (UTC)
            <input type="datetime-local" value={startInput} onChange={(e) => setStartInput(e.target.value)} className="mt-1 block" />
          </label>
          <label className="text-muted">Starting balance (USDT)
            <input type="number" min={100} value={balanceInput} onChange={(e) => setBalanceInput(e.target.value)} className="mt-1 block w-32" />
          </label>
          <p className="max-w-sm text-muted">The chart is cut at this date. Candles appear one at a time, so you trade without seeing what comes next. Fee 0.05% per side, spread 0.02%.</p>
          <button onClick={startReplay} disabled={loading} className="rounded-md bg-accent px-3 py-1.5 font-medium text-bg disabled:opacity-50">Start replay</button>
          <button onClick={() => setSetupOpen(false)} className="px-2 py-1.5 text-muted">Cancel</button>
        </div>
      )}

      {/* Replay controls */}
      {session && st && (
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-panel-2 px-3 py-2 text-xs">
          <button onClick={() => setPlaying((p) => !p)} className="w-20 rounded-md bg-accent px-2 py-1 font-medium text-bg" title="Space" aria-label={playing ? "Pause" : "Play"}>{playing ? "❚❚ Pause" : "▶ Play"}</button>
          <button onClick={advance} className="rounded-md border border-line px-2 py-1" title="Shift + →" aria-label="Next candle">Next candle ⏭</button>
          <label className="flex items-center gap-1 text-muted">Speed
            <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
              {SPEEDS.map((s) => <option key={s} value={s}>{s} candle{s > 1 ? "s" : ""}/s</option>)}
            </select>
          </label>
          <div className="flex min-w-40 flex-1 items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded bg-line"><div className="h-full bg-accent" style={{ width: `${(progress * 100).toFixed(1)}%` }} /></div>
            <span className="num text-muted">{cur ? iso(cur.time) : ""} UTC</span>
          </div>
          <span className="hidden text-muted lg:inline">Space: play/pause · Shift+→: next candle</span>
          <button onClick={() => setTicketOpen((o) => !o)} className="rounded-md border border-line px-2 py-1 md:hidden">{ticketOpen ? "Hide ticket" : "Order ticket"}</button>
        </div>
      )}

      {error && <div className="border-b border-bad/30 bg-bad/10 px-3 py-1.5 text-xs text-bad">{error}</div>}

      <div className="relative flex min-h-0 flex-1">
        {/* Drawing tools */}
        <div className="flex w-10 shrink-0 flex-col items-center gap-0.5 overflow-y-auto border-r border-line bg-panel py-2">
          {DRAWING_TOOLS.map((t) => (
            <button key={t.name} title={t.label} aria-label={t.label} onClick={() => handleRef.current?.startDrawing(t.name, magnet)} className="grid h-8 w-8 place-items-center rounded text-sm text-muted hover:bg-panel-2 hover:text-text">
              {t.icon}
            </button>
          ))}
          <div className="my-1 h-px w-6 bg-line" />
          <button title="Magnet: snap to candle prices" aria-label="Magnet" onClick={() => setMagnet((m) => !m)} className={`grid h-8 w-8 place-items-center rounded text-sm ${magnet ? "bg-accent/20 text-accent" : "text-muted hover:bg-panel-2"}`}>⊙</button>
          <button title="Remove all drawings" aria-label="Remove all drawings" onClick={() => handleRef.current?.clearDrawings()} className="grid h-8 w-8 place-items-center rounded text-sm text-muted hover:bg-panel-2 hover:text-bad">🗑</button>
        </div>

        {/* Chart + bottom panel */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <div ref={elRef} className="absolute inset-0" />
            {loading && <div className="absolute inset-0 grid place-items-center bg-bg/60 text-sm text-muted">Loading candles…</div>}
          </div>

          {session && st && (
            <div className="h-48 shrink-0 overflow-auto border-t border-line bg-panel text-xs">
              <div className="sticky top-0 flex gap-1 border-b border-line bg-panel px-2">
                {(["positions", "history", "stats"] as const).map((t) => (
                  <button key={t} onClick={() => setTab(t)} className={`px-3 py-2 capitalize ${tab === t ? "border-b-2 border-accent text-text" : "text-muted"}`}>
                    {t === "positions" ? `Positions (${st.positions.length})` : t === "history" ? `History (${st.trades.length})` : "Stats"}
                  </button>
                ))}
              </div>
              {tab === "positions" && renderPositions()}
              {tab === "history" && renderHistory()}
              {tab === "stats" && renderStats()}
            </div>
          )}
        </div>

        {/* Order ticket */}
        {session && st && (
          <aside className={`${ticketOpen ? "absolute inset-y-0 right-0 z-20 block shadow-2xl" : "hidden"} w-64 shrink-0 overflow-y-auto border-l border-line bg-panel p-3 text-xs md:static md:block md:shadow-none`}>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Balance" value={fmt.money(st.balance)} />
              <Stat label="Equity" value={fmt.money(eq)} />
              <Stat label="Open P&L" value={fmt.money(openPnl)} tone={openPnl >= 0 ? "text-accent" : "text-bad"} />
              <Stat label="Net P&L" value={fmt.money(eq - st.settings.startingBalance)} tone={eq >= st.settings.startingBalance ? "text-accent" : "text-bad"} />
            </div>
            <div className="mt-3 border-t border-line pt-3">
              <div className="num mb-2 text-center text-lg">{price.toFixed(dp)}</div>
              <div className="grid grid-cols-2 gap-1">
                <button onClick={() => setSide(1)} className={`rounded-md py-1.5 font-medium ${side === 1 ? "bg-accent text-bg" : "border border-line text-muted"}`}>Buy</button>
                <button onClick={() => setSide(-1)} className={`rounded-md py-1.5 font-medium ${side === -1 ? "bg-bad text-white" : "border border-line text-muted"}`}>Sell</button>
              </div>
              <div className="mt-3 flex gap-1">
                {(["risk", "units"] as const).map((m) => (
                  <button key={m} onClick={() => setSizeMode(m)} className={`flex-1 rounded px-2 py-1 ${sizeMode === m ? "bg-panel-2 text-text" : "text-muted"}`}>{m === "risk" ? "Risk %" : "Units"}</button>
                ))}
              </div>
              {sizeMode === "risk" ? (
                <label className="mt-2 block text-muted">Risk % of equity<input type="number" step={0.25} min={0.1} value={riskPct} onChange={(e) => setRiskPct(e.target.value)} className="mt-1 w-full" /></label>
              ) : (
                <label className="mt-2 block text-muted">Units<input type="number" step="any" min={0} value={units} onChange={(e) => setUnits(e.target.value)} className="mt-1 w-full" /></label>
              )}
              <label className="mt-2 block text-muted">Stop-loss<input type="number" step="any" placeholder={(price * (1 - side * 0.01)).toFixed(dp)} value={stop} onChange={(e) => setStop(e.target.value)} className="mt-1 w-full" /></label>
              <label className="mt-2 block text-muted">Take-profit<input type="number" step="any" placeholder={(price * (1 + side * 0.02)).toFixed(dp)} value={target} onChange={(e) => setTarget(e.target.value)} className="mt-1 w-full" /></label>
              <div className="mt-1 flex gap-1">
                {[1, 2, 3].map((r) => <button key={r} onClick={() => setRR(r)} className="flex-1 rounded border border-line py-0.5 text-muted hover:text-text">1:{r}</button>)}
              </div>
              <div className="mt-2 text-muted">Size: <span className="num text-text">{Number.isFinite(ticketUnits) ? ticketUnits.toPrecision(4) : "—"}</span> · Value <span className="num text-text">{fmt.money(ticketUnits * price || 0)}</span></div>
              <button onClick={submit} className={`mt-2 w-full rounded-md py-2 font-medium ${side === 1 ? "bg-accent text-bg" : "bg-bad text-white"}`}>
                {side === 1 ? "Buy" : "Sell"} at market
              </button>
              {ticketMsg && <p className="mt-2 text-warn">{ticketMsg}</p>}
              <button onClick={() => { setStop(""); setTarget(""); }} className="mt-2 w-full text-muted hover:text-text">Clear levels</button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );

  // ---- bottom tabs (closures over current render) ---------------------------

  function renderPositions() {
    if (!st || st.positions.length === 0) return <p className="p-3 text-muted">No open positions. Use the order ticket on the right.</p>;
    return (
      <table className="w-full">
        <thead className="text-left text-muted"><tr><th className="px-3 py-1.5">ID</th><th>Side</th><th>Units</th><th>Entry</th><th>Stop</th><th>Target</th><th>P&L</th><th /></tr></thead>
        <tbody className="num">
          {st.positions.map((p) => {
            const pnl = (price - p.entryPrice) * p.side * p.units;
            return (
              <tr key={p.id} className="border-t border-line">
                <td className="px-3 py-1.5">{p.id}</td>
                <td className={p.side === 1 ? "text-accent" : "text-bad"}>{p.side === 1 ? "Buy" : "Sell"}</td>
                <td>{p.units.toPrecision(4)}</td>
                <td>{p.entryPrice.toFixed(dp)}</td>
                <td><LevelInput value={p.stop} onSave={(v) => tryModify(p.id, { stop: v })} /></td>
                <td><LevelInput value={p.target} onSave={(v) => tryModify(p.id, { target: v })} /></td>
                <td className={pnl >= 0 ? "text-accent" : "text-bad"}>{fmt.money(pnl)}</td>
                <td><button onClick={() => update((s) => ({ ...s, state: closePosition(s.state, bars, p.id), updatedAt: Date.now() }))} className="rounded border border-line px-2 py-0.5 font-sans hover:border-bad hover:text-bad">Close</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }

  function renderHistory() {
    if (!st || st.trades.length === 0) return <p className="p-3 text-muted">Closed trades appear here. Add notes and tags to build your journal.</p>;
    return (
      <table className="w-full">
        <thead className="text-left text-muted"><tr><th className="px-3 py-1.5">ID</th><th>Side</th><th>Entry</th><th>Exit</th><th>Reason</th><th>P&L</th><th>R</th><th>Notes</th><th>Tags</th></tr></thead>
        <tbody className="num">
          {[...st.trades].reverse().map((t) => (
            <tr key={t.id} className="border-t border-line">
              <td className="px-3 py-1.5">{t.id}</td>
              <td className={t.side === 1 ? "text-accent" : "text-bad"}>{t.side === 1 ? "Buy" : "Sell"}</td>
              <td>{t.entryPrice.toFixed(dp)}<span className="block text-[10px] text-muted">{iso(t.entryTime)}</span></td>
              <td>{t.exitPrice.toFixed(dp)}<span className="block text-[10px] text-muted">{iso(t.exitTime)}</span></td>
              <td className="font-sans text-muted">{t.reason}</td>
              <td className={t.pnl >= 0 ? "text-accent" : "text-bad"}>{fmt.money(t.pnl)}</td>
              <td>{t.r === null ? "—" : t.r.toFixed(2)}</td>
              <td><input defaultValue={t.notes} placeholder="Why did you take it?" onBlur={(e) => update((s) => ({ ...s, state: annotateTrade(s.state, t.id, { notes: e.target.value.slice(0, 500) }) }))} className="w-48 font-sans" /></td>
              <td><input defaultValue={t.tags.join(", ")} placeholder="breakout, london" onBlur={(e) => update((s) => ({ ...s, state: annotateTrade(s.state, t.id, { tags: e.target.value.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 8) }) }))} className="w-32 font-sans" /></td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  function renderStats() {
    if (!stats) return null;
    const items: [string, string][] = [
      ["Trades", String(stats.trades)],
      ["Win rate", fmt.pct(stats.winRate)],
      ["Net P&L", fmt.money(stats.netPnl)],
      ["Profit factor", stats.profitFactor === null ? "—" : stats.profitFactor.toFixed(2)],
      ["Avg R", stats.avgR === null ? "—" : stats.avgR.toFixed(2)],
      ["Expectancy", fmt.money(stats.expectancy)],
      ["Avg win", fmt.money(stats.avgWin)],
      ["Avg loss", fmt.money(stats.avgLoss)],
      ["Max drawdown", fmt.pct(stats.maxDrawdownPct)],
      ["Losing streak", String(stats.longestLosingStreak)],
    ];
    return (
      <div className="grid grid-cols-2 gap-3 p-3 sm:grid-cols-5">
        {items.map(([l, v]) => <Stat key={l} label={l} value={v} />)}
      </div>
    );
  }

  function tryModify(id: string, levels: { stop?: number | null; target?: number | null }) {
    if (!session) return;
    try {
      setSession({ ...session, state: modifyPosition(session.state, bars, id, levels), updatedAt: Date.now() });
      setTicketMsg(null);
    } catch (e) {
      setTicketMsg(e instanceof ReplayError ? e.message : "Could not change levels");
    }
  }
}

function Stat({ label, value, tone = "text-text" }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className="text-[10px] text-muted">{label}</div>
      <div className={`num text-sm ${tone}`}>{value}</div>
    </div>
  );
}

function LevelInput({ value, onSave }: { value?: number; onSave: (v: number | null) => void }) {
  return (
    <input
      type="number"
      step="any"
      defaultValue={value ?? ""}
      placeholder="—"
      onBlur={(e) => {
        const v = e.target.value.trim();
        const n = v === "" ? null : Number(v);
        if ((n ?? undefined) !== value) onSave(n);
      }}
      className="w-24"
    />
  );
}
