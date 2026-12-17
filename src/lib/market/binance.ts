import type { Bar } from "./data";

/**
 * Binance public market data (spot klines). No API key, read-only.
 * Uses data-api.binance.vision, Binance's market-data-only endpoint.
 * Terms: https://www.binance.com/en/terms — market data is shown to users with attribution.
 */
export const BINANCE_BASE = "https://data-api.binance.vision";

export const BINANCE_SYMBOLS = [
  { symbol: "BTCUSDT", label: "Bitcoin / USDT" },
  { symbol: "ETHUSDT", label: "Ethereum / USDT" },
  { symbol: "SOLUSDT", label: "Solana / USDT" },
  { symbol: "BNBUSDT", label: "BNB / USDT" },
  { symbol: "XRPUSDT", label: "XRP / USDT" },
  { symbol: "ADAUSDT", label: "Cardano / USDT" },
  { symbol: "DOGEUSDT", label: "Dogecoin / USDT" },
  { symbol: "PAXGUSDT", label: "PAX Gold (gold-backed) / USDT" },
  { symbol: "EURUSDT", label: "Euro / USDT" },
  { symbol: "AVAXUSDT", label: "Avalanche / USDT" },
  { symbol: "DOTUSDT", label: "Polkadot / USDT" },
  { symbol: "LINKUSDT", label: "Chainlink / USDT" },
  { symbol: "LTCUSDT", label: "Litecoin / USDT" },
  { symbol: "TRXUSDT", label: "TRON / USDT" },
  { symbol: "BCHUSDT", label: "Bitcoin Cash / USDT" },
  { symbol: "ATOMUSDT", label: "Cosmos / USDT" },
  { symbol: "NEARUSDT", label: "NEAR / USDT" },
  { symbol: "UNIUSDT", label: "Uniswap / USDT" },
  { symbol: "AAVEUSDT", label: "Aave / USDT" },
  { symbol: "SUIUSDT", label: "Sui / USDT" },
  { symbol: "TONUSDT", label: "Toncoin / USDT" },
  { symbol: "SHIBUSDT", label: "Shiba Inu / USDT" },
  { symbol: "PEPEUSDT", label: "Pepe / USDT" },
  { symbol: "ETHBTC", label: "Ethereum / Bitcoin" },
] as const;

export const BINANCE_INTERVALS = ["1m", "5m", "15m", "30m", "1h", "2h", "4h", "12h", "1d", "1w"] as const;
export type BinanceInterval = (typeof BINANCE_INTERVALS)[number];

export const MAX_BARS = 5000;
const PAGE = 1000;

export function isBinanceSymbol(s: string): boolean {
  return BINANCE_SYMBOLS.some((x) => x.symbol === s);
}
export function isBinanceInterval(s: string): s is BinanceInterval {
  return (BINANCE_INTERVALS as readonly string[]).includes(s);
}

type RawKline = [number, string, string, string, string, string, ...unknown[]];

export function parseKlines(raw: RawKline[]): Bar[] {
  return raw.map((k) => ({
    time: k[0],
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5]),
  }));
}

/**
 * The `bars` closed candles ending at `end` (default: now), paging backwards 1000 at a time.
 * The still-forming candle is dropped so backtests only see final values.
 */
export async function fetchBinanceKlines(
  symbol: string,
  interval: BinanceInterval,
  bars: number,
  fetchImpl: typeof fetch = fetch,
  now = Date.now(),
  end?: number,
): Promise<Bar[]> {
  if (!isBinanceSymbol(symbol)) throw new Error(`Unsupported symbol ${symbol}`);
  const want = Math.min(Math.max(Math.floor(bars), 50), MAX_BARS);
  let out: Bar[] = [];
  let endTime: number | undefined = end;
  while (out.length < want + 1) {
    const limit = Math.min(PAGE, want + 1 - out.length);
    const url = `${BINANCE_BASE}/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}${endTime ? `&endTime=${endTime}` : ""}`;
    const res = await fetchImpl(url, { headers: { accept: "application/json" } });
    if (!res.ok) throw new Error(`Binance returned ${res.status}`);
    const page = parseKlines((await res.json()) as RawKline[]);
    if (page.length === 0) break;
    out = [...page, ...out];
    endTime = page[0].time - 1;
    if (page.length < limit) break;
  }
  const ms = intervalMs(interval);
  const closed = out.filter((b) => b.time + ms <= now);
  return closed.slice(-want);
}

export function intervalMs(i: BinanceInterval): number {
  const M = 60_000;
  return { "1m": M, "5m": 5 * M, "15m": 15 * M, "30m": 30 * M, "1h": 60 * M, "2h": 120 * M, "4h": 240 * M, "12h": 720 * M, "1d": 1440 * M, "1w": 10080 * M }[i];
}
