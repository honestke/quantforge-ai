import { cacheLife } from "next/cache";
import { fetchBinanceKlines, type BinanceInterval } from "./binance";

/**
 * Cached Binance candles shared by the API route and server pages.
 * With `end`, returns history ending at that time (used by chart replay); that data never changes.
 */
export async function getBinanceBars(symbol: string, interval: BinanceInterval, bars: number, end?: number) {
  "use cache";
  if (end !== undefined) cacheLife("days");
  else if (interval === "1d" || interval === "1w") cacheLife("hours");
  else cacheLife("minutes");
  const data = await fetchBinanceKlines(symbol, interval, bars, fetch, Date.now(), end);
  return { bars: data, fetchedAt: Date.now() };
}
