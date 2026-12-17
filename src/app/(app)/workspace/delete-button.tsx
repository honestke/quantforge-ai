"use client";

import { useTransition } from "react";
import { deleteBacktest } from "@/app/actions/workspace";

export function DeleteButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      className="text-muted hover:text-bad disabled:opacity-50"
      onClick={() => {
        if (confirm("Delete this saved backtest? This cannot be undone.")) start(async () => void (await deleteBacktest(id)));
      }}
    >
      {pending ? "Deleting…" : "Delete"}
    </button>
  );
}
