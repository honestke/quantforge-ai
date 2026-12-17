/** OHLCV bar. `time` is a UTC epoch in milliseconds. */
export interface Bar {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** Deterministic PRNG (mulberry32) so backtests on synthetic data are reproducible. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand: () => number): number {
  const u = Math.max(rand(), 1e-12);
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export interface SyntheticOptions {
  bars: number;
  start?: number;
  startPrice?: number;
  /** Bar length in ms. Default one hour. */
  interval?: number;
  /** Per-bar drift and volatility of log returns. */
  drift?: number;
  volatility?: number;
  seed?: number;
}

/**
 * Synthetic price series (geometric Brownian motion with regime switching).
 * This is clearly labelled as synthetic everywhere it is shown: it exists so the
 * engines can be exercised before a licensed market-data feed is connected.
 */
export function syntheticSeries(opts: SyntheticOptions): Bar[] {
  const {
    bars,
    start = Date.UTC(2025, 0, 1),
    startPrice = 1.1,
    interval = 3_600_000,
    drift = 0,
    volatility = 0.0015,
    seed = 42,
  } = opts;
  const rand = seededRandom(seed);
  const out: Bar[] = [];
  let price = startPrice;
  let regimeDrift = drift;
  for (let i = 0; i < bars; i++) {
    if (rand() < 0.01) regimeDrift = drift + (rand() - 0.5) * volatility * 0.6;
    const open = price;
    const ret = regimeDrift + volatility * gaussian(rand);
    const close = open * Math.exp(ret);
    const wick = Math.abs(volatility * gaussian(rand)) * open * 0.5;
    out.push({
      time: start + i * interval,
      open,
      high: Math.max(open, close) + wick,
      low: Math.min(open, close) - wick,
      close,
      volume: Math.round(1000 + rand() * 4000),
    });
    price = close;
  }
  return out;
}

export function closes(bars: Bar[]): number[] {
  return bars.map((b) => b.close);
}
