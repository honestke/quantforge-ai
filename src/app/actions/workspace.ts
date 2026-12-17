"use server";

import { revalidatePath } from "next/cache";
import { createClient, supabaseConfigured } from "@/lib/supabase/server";
import { STRATEGIES } from "@/lib/backtest/strategies";
import type { Metrics } from "@/lib/backtest/engine";

export type SaveResult = { ok: true } | { ok: false; error: string; needsSignIn?: boolean };

const METRIC_KEYS: (keyof Metrics)[] = ["netProfit", "returnPct", "maxDrawdownPct", "winRate", "profitFactor", "trades", "avgTrade", "sharpe", "exposurePct"];

export async function saveBacktest(input: { name: string; setup: unknown; metrics: Metrics; dataLabel: string }): Promise<SaveResult> {
  if (!supabaseConfigured()) return { ok: false, error: "Accounts are not set up on this server yet." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Sign in to save backtests.", needsSignIn: true };

  const name = String(input.name ?? "").trim().slice(0, 80);
  if (!name) return { ok: false, error: "Give it a name." };
  const setup = input.setup as Record<string, unknown>;
  const strategyId = String(setup?.strategyId ?? "");
  if (!STRATEGIES.some((s) => s.id === strategyId)) return { ok: false, error: "Unknown strategy." };
  // Keep only known numeric metrics (Infinity profit factor is stored as null).
  const metrics = Object.fromEntries(METRIC_KEYS.map((k) => [k, Number.isFinite(Number(input.metrics?.[k])) ? Number(input.metrics[k]) : null]));

  const { error } = await supabase.from("saved_backtests").insert({
    name,
    strategy_id: strategyId,
    data_label: String(input.dataLabel ?? "").slice(0, 80),
    setup,
    metrics,
  });
  if (error) return { ok: false, error: "Could not save. Try again." };
  revalidatePath("/workspace");
  return { ok: true };
}

export async function deleteBacktest(id: string): Promise<SaveResult> {
  if (!supabaseConfigured()) return { ok: false, error: "Accounts are not set up." };
  const supabase = await createClient();
  // RLS limits this to the caller's own rows.
  const { error } = await supabase.from("saved_backtests").delete().eq("id", id);
  if (error) return { ok: false, error: "Could not delete." };
  revalidatePath("/workspace");
  return { ok: true };
}
