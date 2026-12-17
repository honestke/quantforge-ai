import { MAX_BARS, intervalMs, isBinanceInterval, isBinanceSymbol } from "@/lib/market/binance";
import { getBinanceBars } from "@/lib/market/cached";

/**
 * GET /api/market/klines?symbol=BTCUSDT&interval=1h&bars=2000[&end=<ms>]
 * Real candles from Binance public data; `end` returns history ending at that time.
 */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const symbol = q.get("symbol") ?? "BTCUSDT";
  const interval = q.get("interval") ?? "1h";
  const bars = Number(q.get("bars") ?? 2000);
  if (!isBinanceSymbol(symbol)) return Response.json({ error: "Unsupported symbol" }, { status: 400 });
  if (!isBinanceInterval(interval)) return Response.json({ error: "Unsupported interval" }, { status: 400 });
  if (!Number.isFinite(bars) || bars < 50 || bars > MAX_BARS) return Response.json({ error: `bars must be 50-${MAX_BARS}` }, { status: 400 });
  const endRaw = q.get("end");
  let end: number | undefined;
  if (endRaw !== null) {
    end = Number(endRaw);
    if (!Number.isFinite(end) || end < Date.UTC(2017, 0, 1)) return Response.json({ error: "Invalid end" }, { status: 400 });
    const step = intervalMs(interval);
    end = Math.floor(end / step) * step - 1; // align so the cache key is stable
    if (end >= Date.now()) end = undefined;
  }
  try {
    const data = await getBinanceBars(symbol, interval, Math.floor(bars), end);
    return Response.json({ source: "binance", symbol, interval, ...data });
  } catch (e) {
    return Response.json({ error: `Market data unavailable: ${(e as Error).message}` }, { status: 502 });
  }
}
