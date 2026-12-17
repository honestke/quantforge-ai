"use client";

import { useState } from "react";
import { Badge, Card, Notice, fmt } from "@/components/ui";
import { Table } from "@/components/table";
import { QUANTUM_PROVIDERS, sampleProblem, solveAnnealing, solveExact, solveGreedy, type ExperimentResult } from "@/lib/quantum/portfolio";

export function QuantumLab() {
  const [n, setN] = useState(12);
  const [k, setK] = useState(4);
  const [seed, setSeed] = useState(3);
  const [results, setResults] = useState<ExperimentResult[]>([]);

  const run = () => {
    const p = sampleProblem(n, Math.min(k, n), seed);
    setResults([solveExact(p), solveGreedy(p), solveAnnealing(p, { seed })]);
  };
  const optimum = results.find((r) => r.solver === "exact")?.objective;

  return (
    <div className="space-y-4">
      <Notice>
        No quantum hardware is connected. Every run below executes on a classical CPU. Simulated annealing is a quantum-inspired classical method and is labelled that way. No claim is made that quantum methods improve trading returns.
      </Notice>
      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card title="Experiment">
          <div className="space-y-3 text-xs">
            <label className="block text-muted">Assets (variables)<input type="number" min={4} max={16} className="mt-1 w-full num" value={n} onChange={(e) => setN(Math.min(16, Math.max(4, Number(e.target.value))))} /></label>
            <label className="block text-muted">Pick K assets<input type="number" min={1} max={n} className="mt-1 w-full num" value={k} onChange={(e) => setK(Number(e.target.value))} /></label>
            <label className="block text-muted">Dataset seed<input type="number" className="mt-1 w-full num" value={seed} onChange={(e) => setSeed(Number(e.target.value))} /></label>
            <p className="text-muted">Objective: minimise risk aversion × portfolio variance − expected return, equal weights, exactly K assets. Dataset: synthetic one-factor covariance model.</p>
            <button onClick={run} className="w-full rounded-md border border-accent-2/40 bg-accent-2/15 py-1.5 text-accent-2">Run all solvers</button>
          </div>
        </Card>
        <div className="space-y-4">
          <Card title="Results vs classical benchmark">
            {results.length ? (
              <Table
                head={["Solver", "Label", "Hardware", "Selection", "Objective", "Gap to optimum", "Exp. return", "Risk", "Time"]}
                rows={results.map((r) => [
                  r.solver,
                  <Badge key="l" color={r.solver === "annealing" ? "blue" : "gray"}>{r.label}</Badge>,
                  r.hardware,
                  r.selection.join(", "),
                  r.objective.toFixed(5),
                  optimum === undefined ? "—" : `${(((r.objective - optimum) / Math.abs(optimum || 1)) * 100).toFixed(2)}%`,
                  fmt.pct(r.expectedReturn * 100),
                  fmt.pct(r.risk * 100),
                  `${r.millis.toFixed(1)} ms`,
                ])}
              />
            ) : (
              <p className="text-xs text-muted">Run an experiment to compare solvers on the same problem ({n} binary variables).</p>
            )}
          </Card>
          <Card title="Quantum providers">
            <ul className="space-y-2 text-xs">
              {QUANTUM_PROVIDERS.map((p) => (
                <li key={p.id} className="flex items-center justify-between">
                  <span>{p.name}</span>
                  <Badge color="amber">{p.configured ? p.device : "not configured"}</Badge>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[11px] text-muted">Hardware runs will use each provider&apos;s own SDK (Qiskit Runtime, Amazon Braket SDK), record device vs simulator, and appear in this table beside the classical baselines.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
