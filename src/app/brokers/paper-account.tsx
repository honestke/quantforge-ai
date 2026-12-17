"use client";

import { useEffect, useRef, useState } from "react";
import { Badge, Card, Stat, fmt } from "@/components/ui";
import { PaperBroker } from "@/lib/brokers/paper";
import { maskAccountNumber, type AccountInfo, type Position } from "@/lib/brokers/types";
import { seededRandom } from "@/lib/market/data";

const ACCOUNT_ID = "QF-PAPER-10024821";
const START = Date.UTC(2026, 11, 17, 9);

/** A working paper account driven by a simulated quote stream. */
export function PaperAccount() {
  const broker = useRef<PaperBroker | null>(null);
  const tick = useRef({ n: 0, mid: 1.1, rand: seededRandom(5) });
  const [acct, setAcct] = useState<AccountInfo | null>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [log, setLog] = useState<string[]>([]);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [n, setN] = useState(0);
  const [mid, setMid] = useState(1.1);

  const refresh = async () => {
    const b = broker.current!;
    setAcct(await b.getAccount());
    setPositions(await b.getPositions());
    setLog(b.log.slice(-6).map((l) => l.event).reverse());
    setLastSync(Date.now());
    setMid(tick.current.mid);
  };

  useEffect(() => {
    const b = new PaperBroker(ACCOUNT_ID, 10_000, { slippage: 0.00001, leverage: 30 });
    broker.current = b;
    const push = () => {
      const t = tick.current;
      t.mid *= 1 + (t.rand() - 0.5) * 0.0006;
      t.n++;
      b.setQuote("EURUSD", { bid: t.mid - 0.00005, ask: t.mid + 0.00005, time: START + t.n * 1000 });
    };
    push();
    void refresh();
    const id = setInterval(() => {
      push();
      void refresh();
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const trade = async (side: "buy" | "sell") => {
    const b = broker.current!;
    const px = tick.current.mid;
    const res = await b.placeOrder({
      symbol: "EURUSD",
      side,
      units: 10_000,
      type: "market",
      stopLoss: side === "buy" ? px - 0.002 : px + 0.002,
      takeProfit: side === "buy" ? px + 0.003 : px - 0.003,
      clientOrderId: `ui-${n}`,
    });
    setN(n + 1);
    if (!res.ok) setLog((l) => [`REJECTED: ${res.error}`, ...l]);
    await refresh();
  };

  return (
    <Card title="Connected accounts" right={<Badge color="green">Paper · connected</Badge>}>
      {acct && (
        <>
          <div className="grid grid-cols-2 gap-3 text-xs xl:grid-cols-4">
            <Field k="Broker" v={acct.broker} />
            <Field k="Account" v={maskAccountNumber(acct.accountId)} />
            <Field k="Type" v={acct.type} />
            <Field k="Currency" v={acct.currency} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 2xl:grid-cols-6">
            <Stat label="Balance" value={fmt.money(acct.balance)} />
            <Stat label="Equity" value={fmt.money(acct.equity)} tone={acct.equity >= acct.balance ? "good" : "bad"} />
            <Stat label="Used margin" value={fmt.money(acct.margin)} />
            <Stat label="Free margin" value={fmt.money(acct.freeMargin)} />
            <Stat label="Open trades" value={positions.length} />
            <Stat label="EURUSD" value={mid.toFixed(5)} />
          </div>
          <div className="mt-2 text-[11px] text-muted num">Last sync {lastSync ? new Date(lastSync).toLocaleTimeString() : "—"} · simulated quote feed</div>
          <div className="mt-3 flex gap-2 text-xs">
            <button onClick={() => trade("buy")} className="rounded-md border border-accent/40 bg-accent/15 px-3 py-1.5 text-accent">Buy 10k</button>
            <button onClick={() => trade("sell")} className="rounded-md border border-bad/40 bg-bad/15 px-3 py-1.5 text-bad">Sell 10k</button>
          </div>
          {positions.length > 0 && (
            <table className="mt-3 w-full text-xs num">
              <tbody>
                {positions.map((p) => (
                  <tr key={p.id} className="border-t border-line">
                    <td className="py-1">{p.id}</td>
                    <td>{p.side}</td>
                    <td>{p.units.toLocaleString()}</td>
                    <td>{p.openPrice.toFixed(5)}</td>
                    <td className={p.profit >= 0 ? "text-accent" : "text-bad"}>{fmt.money(p.profit)}</td>
                    <td className="text-right">
                      <button className="text-muted hover:text-text" onClick={async () => { await broker.current!.closePosition(p.id); await refresh(); }}>close</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {log.length > 0 && <ul className="mt-3 space-y-0.5 text-[11px] text-muted num">{log.map((l, i) => <li key={i}>{l}</li>)}</ul>}
        </>
      )}
    </Card>
  );
}

function Field({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <div className="text-muted">{k}</div>
      <div className="num">{v}</div>
    </div>
  );
}
