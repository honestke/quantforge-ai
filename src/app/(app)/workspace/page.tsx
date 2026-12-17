import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/actions/auth";
import { Badge, Card, Notice, PageHeader, fmt } from "@/components/ui";
import { Table } from "@/components/table";
import { getStrategy } from "@/lib/backtest/strategies";
import { createClient, currentUser, supabaseConfigured } from "@/lib/supabase/server";
import { DeleteButton } from "./delete-button";

export const metadata: Metadata = { title: "Workspace" };

export default function Page() {
  return (
    <>
      <PageHeader title="Workspace" sub="Your saved backtests. Saved results are kept as a record and are not editable." />
      {supabaseConfigured() ? (
        <Suspense fallback={<div className="text-sm text-muted">Loading your workspace…</div>}>
          <Saved />
        </Suspense>
      ) : (
        <Notice>Accounts are not set up on this server yet (see docs/ACCOUNTS.md).</Notice>
      )}
    </>
  );
}

interface Row {
  id: string;
  name: string;
  strategy_id: string;
  data_label: string;
  setup: Record<string, unknown>;
  metrics: Record<string, number | null>;
  created_at: string;
}

function labHref(setup: Record<string, unknown>) {
  const q = new URLSearchParams();
  for (const k of ["source", "symbol", "interval", "risk", "tpR"]) if (setup[k] !== undefined) q.set(k, String(setup[k]));
  if (setup.barCount !== undefined) q.set("bars", String(setup.barCount));
  if (setup.strategyId) q.set("strategy", String(setup.strategyId));
  if (setup.params) q.set("params", JSON.stringify(setup.params));
  return `/strategy-lab?${q}`;
}

async function Saved() {
  const user = await currentUser();
  if (!user) {
    return (
      <Card>
        <p className="text-sm text-muted">Sign in to see your saved backtests.</p>
        <Link href="/login" className="mt-2 inline-block text-sm text-accent-2">Sign in →</Link>
      </Card>
    );
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("saved_backtests")
    .select("id, name, strategy_id, data_label, setup, metrics, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = (data ?? []) as Row[];
  const n = (v: number | null | undefined, f: (x: number) => string) => (v === null || v === undefined ? "∞" : f(v));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted">Signed in as <span className="text-text">{user.email}</span></span>
        <form action={signOut}><button className="text-muted hover:text-text">Sign out</button></form>
      </div>
      {error && <Notice>Could not load saved backtests.</Notice>}
      <Card title={`Saved backtests (${rows.length})`}>
        {rows.length === 0 ? (
          <p className="text-sm text-muted">Nothing saved yet. Run a backtest in the <Link href="/strategy-lab" className="text-accent-2">Strategy Lab</Link> and press “Save to workspace”.</p>
        ) : (
          <Table
            head={["Name", "Strategy", "Data", "Return", "Max DD", "Trades", "PF", "Saved", ""]}
            rows={rows.map((r) => [
              <span key="n" className="font-sans">{r.name}</span>,
              safeName(r.strategy_id),
              <Badge key="d" color={r.setup.source === "binance" ? "green" : "amber"}>{r.data_label}</Badge>,
              n(r.metrics.returnPct, fmt.pct),
              n(r.metrics.maxDrawdownPct, fmt.pct),
              n(r.metrics.trades, String),
              n(r.metrics.profitFactor, (x) => fmt.num(x)),
              new Date(r.created_at).toISOString().slice(0, 10),
              <span key="a" className="flex gap-3 font-sans">
                <Link href={labHref(r.setup)} className="text-accent-2">Open in lab</Link>
                <DeleteButton id={r.id} />
              </span>,
            ])}
          />
        )}
        <p className="mt-3 text-[11px] text-muted">Evidence level: backtested. Metrics are those at save time; reopening in the lab reruns the test on current data.</p>
      </Card>
    </div>
  );
}

function safeName(id: string) {
  try {
    return getStrategy(id).name;
  } catch {
    return id;
  }
}
