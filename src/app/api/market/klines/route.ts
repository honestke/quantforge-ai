import { MAX_BARS, isBinanceInterval, isBinanceSymbol } from "@/lib/market/binance";
import { getBinanceBars } from "@/lib/market/cached";

/** GET /api/market/klines?symbol=BTCUSDT&interval=1h&bars=2000 — real candles from Binance public data. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const symbol = q.get("symbol") ?? "BTCUSDT";
  const interval = q.get("interval") ?? "1h";
  const bars = Number(q.get("bars") ?? 2000);
  if (!isBinanceSymbol(symbol)) return Response.json({ error: "Unsupported symbol" }, { status: 400 });
  if (!isBinanceInterval(interval)) return Response.json({ error: "Unsupported interval" }, { status: 400 });
  if (!Number.isFinite(bars) || bars < 50 || bars > MAX_BARS) return Response.json({ error: `bars must be 50-${MAX_BARS}` }, { status: 400 });
  try {
    const data = await getBinanceBars(symbol, interval, Math.floor(bars));
    return Response.json({ source: "binance", symbol, interval, ...data });
  } catch (e) {
    return Response.json({ error: `Market data unavailable: ${(e as Error).message}` }, { status: 502 });
  }
}
