"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Card, Notice, Stat, fmt } from "@/components/ui";
import { annotateTrade, journalStats, type ClosedTrade } from "@/lib/replay/session";
import { deleteSession, saveSession, sessionsSnapshot, subscribeSessions, type SavedSession } from "@/lib/replay/storage";

type Row = ClosedTrade & { sessionId: string; sessionName: string; symbol: string };

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ");

export function Journal() {
  const raw = useSyncExternalStore(subscribeSessions, sessionsSnapshot, () => "[]");
  const sessions = useMemo<SavedSession[]>(() => {
    try {
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }, [raw]);

  const [filter, setFilter] = useState("all");
  const [tag, setTag] = useState("");

  const chosen = filter === "all" ? sessions : sessions.filter((s) => s.id === filter);
  const rows: Row[] = chosen
    .flatMap((s) => s.state.trades.map((t) => ({ ...t, sessionId: s.id, sessionName: s.name, symbol: s.symbol })))
    .filter((t) => !tag || t.tags.includes(tag))
    .sort((a, b) => b.exitTime - a.exitTime);
  // Drawdown % is measured against one account of the average starting balance.
  const startBal = chosen.length ? chosen.reduce((a, s) => a + s.state.settings.startingBalance, 0) / chosen.length : 10_000;
  const stats = journalStats(rows, startBal);
  const allTags = [...new Set(sessions.flatMap((s) => s.state.trades.flatMap((t) => t.tags)))].sort();
  const maxDay = Math.max(1, ...stats.byWeekday.map((d) => Math.abs(d.pnl)));

  const annotate = (r: Row, patch: { notes?: string; tags?: string[] }) => {
    const s = sessions.find((x) => x.id === r.sessionId);
    if (s) saveSession({ ...s, state: annotateTrade(s.state, r.id, patch) });
  };

  if (sessions.length === 0) {
    return (
      <Card>
        <p className="text-sm text-muted">No replay sessions yet. Open the chart, press <span className="text-text">▶ Replay</span>, pick a date and start trading candle by candle. Every closed trade lands here.</p>
        <Link href="/chart" className="mt-3 inline-block rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-bg">Open the chart</Link>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="text-muted">Session{" "}
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="ml-1">
            <option value="all">All sessions ({sessions.length})</option>
            {sessions.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="text-muted">Tag{" "}
          <select value={tag} onChange={(e) => setTag(e.target.value)} className="ml-1">
            <option value="">Any</option>
            {allTags.map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <span className="text-muted">Saved in this browser.</span>
      </div>

      <Card title="Performance">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-8">
          <Stat label="Trades" value={stats.trades} />
          <Stat label="Win rate" value={fmt.pct(stats.winRate)} />
          <Stat label="Net P&L" value={fmt.money(stats.netPnl)} tone={stats.netPnl >= 0 ? "good" : "bad"} />
          <Stat label="Profit factor" value={stats.profitFactor === null ? "—" : stats.profitFactor.toFixed(2)} />
          <Stat label="Avg R" value={stats.avgR === null ? "—" : stats.avgR.toFixed(2)} />
          <Stat label="Expectancy" value={fmt.money(stats.expectancy)} />
          <Stat label="Max drawdown" value={fmt.pct(stats.maxDrawdownPct)} tone="warn" />
          <Stat label="Losing streak" value={stats.longestLosingStreak} />
        </div>
        {stats.trades > 0 && stats.trades < 30 && <div className="mt-3"><Notice>{stats.trades} trades is a small sample. Aim for at least 30 before trusting these numbers.</Notice></div>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="P&L by weekday (entry, UTC)">
          <div className="space-y-1.5 text-xs">
            {stats.byWeekday.map((d) => (
              <div key={d.day} className="flex items-center gap-2">
                <span className="w-8 text-muted">{d.day}</span>
                <div className="relative h-3 flex-1 rounded bg-panel-2">
                  <div className={`absolute top-0 h-3 rounded ${d.pnl >= 0 ? "left-1/2 bg-accent" : "right-1/2 bg-bad"}`} style={{ width: `${(Math.abs(d.pnl) / maxDay) * 50}%` }} />
                </div>
                <span className={`num w-20 text-right ${d.pnl >= 0 ? "text-accent" : "text-bad"}`}>{fmt.money(d.pnl)}</span>
                <span className="num w-8 text-right text-muted">{d.trades}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Sessions">
          <ul className="space-y-1.5 text-xs">
            {sessions.map((s) => {
              const st = journalStats(s.state.trades, s.state.settings.startingBalance);
              return (
                <li key={s.id} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">{s.name}</span>
                  <span className="flex shrink-0 items-center gap-3">
                    <span className="num text-muted">{st.trades} trades</span>
                    <span className={`num ${st.netPnl >= 0 ? "text-accent" : "text-bad"}`}>{fmt.money(st.netPnl)}</span>
                    <button className="text-muted hover:text-bad" onClick={() => confirm(`Delete "${s.name}" and its trades? This cannot be undone.`) && deleteSession(s.id)}>Delete</button>
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <Card title={`Trades (${rows.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-left text-muted">
              <tr><th className="py-1.5 pr-3">Closed</th><th className="pr-3">Market</th><th className="pr-3">Side</th><th className="pr-3">Entry</th><th className="pr-3">Exit</th><th className="pr-3">Reason</th><th className="pr-3">P&L</th><th className="pr-3">R</th><th className="pr-3">Notes</th><th>Tags</th></tr>
            </thead>
            <tbody className="num">
              {rows.map((t) => (
                <tr key={`${t.sessionId}-${t.id}`} className="border-t border-line">
                  <td className="py-1.5 pr-3">{iso(t.exitTime)}</td>
                  <td className="pr-3">{t.symbol}</td>
                  <td className={`pr-3 ${t.side === 1 ? "text-accent" : "text-bad"}`}>{t.side === 1 ? "Buy" : "Sell"}</td>
                  <td className="pr-3">{t.entryPrice.toPrecision(6)}</td>
                  <td className="pr-3">{t.exitPrice.toPrecision(6)}</td>
                  <td className="pr-3 font-sans text-muted">{t.reason}</td>
                  <td className={`pr-3 ${t.pnl >= 0 ? "text-accent" : "text-bad"}`}>{fmt.money(t.pnl)}</td>
                  <td className="pr-3">{t.r === null ? "—" : t.r.toFixed(2)}</td>
                  <td className="pr-3"><input defaultValue={t.notes} placeholder="Add a note" onBlur={(e) => e.target.value !== t.notes && annotate(t, { notes: e.target.value.slice(0, 500) })} className="w-56 font-sans" /></td>
                  <td><input defaultValue={t.tags.join(", ")} placeholder="tags" onBlur={(e) => annotate(t, { tags: e.target.value.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 8) })} className="w-32 font-sans" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
