/**
 * QuantForge Quantum Lab: portfolio selection as a QUBO.
 *
 * Choose exactly K of N assets to minimise  q·risk − return  (binary x_i).
 *   minimise  x'Qx  with  Q = q·Σ − diag(μ) + λ(1'x − K)² penalty
 *
 * Everything in this file runs on classical hardware:
 *  - "exact"      brute-force enumeration (classical, optimal for small N)
 *  - "greedy"     classical heuristic baseline
 *  - "annealing"  simulated annealing — a *quantum-inspired* classical method
 * Real quantum runs go through a QuantumProvider (IBM Quantum / Qiskit Runtime,
 * Amazon Braket) and are labelled with the device used. None is configured here.
 */
import { seededRandom } from "../market/data";

export interface PortfolioProblem {
  assets: string[];
  expectedReturns: number[];
  covariance: number[][];
  k: number;
  riskAversion: number;
}

export type Solver = "exact" | "greedy" | "annealing";

export interface ExperimentResult {
  solver: Solver;
  hardware: string;
  isQuantumHardware: boolean;
  label: string;
  selection: string[];
  objective: number;
  expectedReturn: number;
  risk: number;
  millis: number;
  variables: number;
}

export function buildQubo(p: PortfolioProblem, penalty?: number): number[][] {
  const n = p.assets.length;
  const lam = penalty ?? 2 * (Math.max(...p.expectedReturns.map(Math.abs)) + p.riskAversion * Math.max(...p.covariance.flat().map(Math.abs))) * n;
  const Q = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) Q[i][j] += p.riskAversion * p.covariance[i][j] + lam;
    // λ(Σx − K)² = λ(Σ_ij x_i x_j − 2K Σ x_i + K²); x_i² = x_i, so linear terms go on the diagonal.
    Q[i][i] += -p.expectedReturns[i] - 2 * lam * p.k;
  }
  return Q;
}

export function quboEnergy(Q: number[][], x: number[]): number {
  let e = 0;
  for (let i = 0; i < x.length; i++) if (x[i]) for (let j = 0; j < x.length; j++) if (x[j]) e += Q[i][j];
  return e;
}

function evaluate(p: PortfolioProblem, x: number[]) {
  const idx = x.flatMap((v, i) => (v ? [i] : []));
  const w = 1 / Math.max(idx.length, 1);
  const ret = idx.reduce((a, i) => a + p.expectedReturns[i] * w, 0);
  let variance = 0;
  for (const i of idx) for (const j of idx) variance += w * w * p.covariance[i][j];
  return { ret, risk: Math.sqrt(Math.max(variance, 0)), obj: p.riskAversion * variance * idx.length ** 2 - ret * idx.length };
}

function result(p: PortfolioProblem, solver: Solver, x: number[], t0: number): ExperimentResult {
  const e = evaluate(p, x);
  return {
    solver,
    hardware: "Classical CPU (browser/Node.js)",
    isQuantumHardware: false,
    label: solver === "annealing" ? "Quantum-inspired, classical simulation" : "Classical benchmark",
    selection: p.assets.filter((_, i) => x[i]),
    objective: e.obj,
    expectedReturn: e.ret,
    risk: e.risk,
    millis: performance.now() - t0,
    variables: p.assets.length,
  };
}

export function solveExact(p: PortfolioProblem): ExperimentResult {
  const t0 = performance.now();
  const n = p.assets.length;
  if (n > 22) throw new Error("Exact enumeration limited to 22 assets");
  let best: number[] = [];
  let bestObj = Infinity;
  for (let m = 0; m < 1 << n; m++) {
    let bits = 0;
    for (let i = 0; i < n; i++) if (m & (1 << i)) bits++;
    if (bits !== p.k) continue;
    const x = Array.from({ length: n }, (_, i) => (m >> i) & 1);
    const o = evaluate(p, x).obj;
    if (o < bestObj) {
      bestObj = o;
      best = x;
    }
  }
  return result(p, "exact", best, t0);
}

export function solveGreedy(p: PortfolioProblem): ExperimentResult {
  const t0 = performance.now();
  const n = p.assets.length;
  const x = new Array<number>(n).fill(0);
  for (let c = 0; c < p.k; c++) {
    let bi = -1;
    let bo = Infinity;
    for (let i = 0; i < n; i++) {
      if (x[i]) continue;
      x[i] = 1;
      const o = evaluate(p, x).obj;
      x[i] = 0;
      if (o < bo) {
        bo = o;
        bi = i;
      }
    }
    x[bi] = 1;
  }
  return result(p, "greedy", x, t0);
}

export function solveAnnealing(p: PortfolioProblem, opts: { sweeps?: number; seed?: number } = {}): ExperimentResult {
  const t0 = performance.now();
  const Q = buildQubo(p);
  const n = p.assets.length;
  const rand = seededRandom(opts.seed ?? 7);
  const sweeps = opts.sweeps ?? 2000;
  const x: number[] = Array.from({ length: n }, () => (rand() < p.k / n ? 1 : 0));
  let e = quboEnergy(Q, x);
  let best = [...x];
  let bestE = e;
  const scale = Math.max(...Q.flat().map(Math.abs));
  for (let s = 0; s < sweeps; s++) {
    const T = scale * Math.pow(1e-4, s / sweeps);
    for (let i = 0; i < n; i++) {
      // Energy delta for flipping bit i.
      let delta = Q[i][i];
      for (let j = 0; j < n; j++) if (j !== i && x[j]) delta += Q[i][j] + Q[j][i];
      if (x[i]) delta = -delta;
      if (delta < 0 || rand() < Math.exp(-delta / T)) {
        x[i] ^= 1;
        e += delta;
        if (e < bestE && x.reduce((a, b) => a + b, 0) === p.k) {
          bestE = e;
          best = [...x];
        }
      }
    }
  }
  if (best.reduce((a, b) => a + b, 0) !== p.k) {
    return { ...solveGreedy(p), solver: "annealing", label: "Annealer found no feasible state; greedy fallback shown", millis: performance.now() - t0 };
  }
  return result(p, "annealing", best, t0);
}

/** Connector for genuine quantum services. Implementations must use the provider's own SDK/API. */
export interface QuantumProvider {
  id: "ibm-quantum" | "amazon-braket" | string;
  name: string;
  configured: boolean;
  /** Device or simulator name, e.g. "ibm_brisbane" or "SV1 (simulator)". */
  device: string;
  isSimulator: boolean;
  solveQubo(Q: number[][], shots: number): Promise<{ bitstring: number[]; energy: number }>;
}

export const QUANTUM_PROVIDERS: Omit<QuantumProvider, "solveQubo">[] = [
  { id: "ibm-quantum", name: "IBM Quantum (Qiskit Runtime, QAOA)", configured: false, device: "—", isSimulator: false },
  { id: "amazon-braket", name: "Amazon Braket", configured: false, device: "—", isSimulator: false },
];

/** Sample problem: 10 instruments with a factor-model covariance. Synthetic, for demonstration. */
export function sampleProblem(n = 10, k = 4, seed = 3): PortfolioProblem {
  const rand = seededRandom(seed);
  const names = ["EURUSD", "GBPUSD", "USDJPY", "AUDUSD", "XAUUSD", "US500", "NAS100", "GER40", "BTCUSD", "WTI", "USDCAD", "NZDUSD", "ETHUSD", "UK100", "XAGUSD", "JPN225"];
  const assets = names.slice(0, n);
  const beta = assets.map(() => rand() * 1.2 - 0.2);
  const idio = assets.map(() => 0.01 + rand() * 0.04);
  const fVar = 0.02;
  const covariance = assets.map((_, i) => assets.map((_, j) => beta[i] * beta[j] * fVar + (i === j ? idio[i] ** 2 : 0)));
  const expectedReturns = assets.map((_, i) => 0.02 + beta[i] * 0.05 + (rand() - 0.5) * 0.04);
  return { assets, expectedReturns, covariance, k, riskAversion: 2 };
}
