import { cacheLife } from "next/cache";
import { fetchBinanceKlines, type BinanceInterval } from "./binance";

/** Cached Binance candles shared by the API route and server pages. */
export async function getBinanceBars(symbol: string, interval: BinanceInterval, bars: number) {
  "use cache";
  if (interval === "1d") cacheLife("hours");
  else cacheLife("minutes");
  const data = await fetchBinanceKlines(symbol, interval, bars);
  return { bars: data, fetchedAt: Date.now() };
}
