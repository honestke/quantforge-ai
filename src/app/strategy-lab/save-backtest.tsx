"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { saveBacktest } from "@/app/actions/workspace";
import type { Metrics } from "@/lib/backtest/engine";
import type { LabSetup } from "./strategy-lab";

export function SaveBacktest({ setup, metrics, dataLabel }: { setup: LabSetup; metrics: Metrics; dataLabel: string }) {
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<{ ok: boolean; text: string; signIn?: boolean } | null>(null);

  const save = () =>
    start(async () => {
      const r = await saveBacktest({ name: name || `${setup.strategyId} · ${dataLabel}`, setup, metrics, dataLabel });
      setStatus(r.ok ? { ok: true, text: "Saved to your workspace." } : { ok: false, text: r.error, signIn: r.needsSignIn });
    });

  return (
    <div className="mt-4 border-t border-line pt-3 text-xs">
      <label className="text-muted">Save this backtest
        <input className="mt-1 w-full" placeholder="Name (optional)" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <button onClick={save} disabled={pending} className="mt-2 w-full rounded-md border border-line bg-panel-2 py-1.5 hover:border-accent/50 disabled:opacity-50">
        {pending ? "Saving…" : "Save to workspace"}
      </button>
      {status && (
        <p className={`mt-2 ${status.ok ? "text-accent" : "text-warn"}`}>
          {status.text}{" "}
          {status.ok && <Link href="/workspace" className="text-accent-2">Open workspace →</Link>}
          {status.signIn && <Link href="/login" className="text-accent-2">Sign in →</Link>}
        </p>
      )}
    </div>
  );
}
