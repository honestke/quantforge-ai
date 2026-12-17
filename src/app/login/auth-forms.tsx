"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type AuthState } from "@/app/actions/auth";
import { Card } from "@/components/ui";

export function AuthForms() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [inState, inAction, inPending] = useActionState<AuthState, FormData>(signIn, {});
  const [upState, upAction, upPending] = useActionState<AuthState, FormData>(signUp, {});
  const state = mode === "in" ? inState : upState;
  const pending = mode === "in" ? inPending : upPending;

  return (
    <Card>
      <div className="mb-4 flex gap-2 text-sm">
        {(["in", "up"] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={`rounded-md px-3 py-1 ${mode === m ? "bg-panel-2 text-text" : "text-muted"}`}>
            {m === "in" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>
      <form action={mode === "in" ? inAction : upAction} className="space-y-3 text-sm">
        <label className="block text-muted">Email
          <input name="email" type="email" autoComplete="email" required className="mt-1 w-full" />
        </label>
        <label className="block text-muted">Password
          <input name="password" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} minLength={mode === "up" ? 10 : undefined} required className="mt-1 w-full" />
        </label>
        <button disabled={pending} className="w-full rounded-md border border-accent/40 bg-accent/15 py-2 text-accent disabled:opacity-50">
          {pending ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}
        </button>
        {state.error && <p className="text-xs text-bad">{state.error}</p>}
        {state.message && <p className="text-xs text-accent">{state.message}</p>}
      </form>
    </Card>
  );
}
