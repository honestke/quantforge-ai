"use client";

import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  LineSeries,
  createChart,
  createSeriesMarkers,
  type SeriesMarker,
  type UTCTimestamp,
} from "lightweight-charts";
import type { Bar } from "@/lib/market/data";
import type { Trade } from "@/lib/backtest/engine";

export interface Overlay {
  name: string;
  color: string;
  values: number[]; // aligned with bars; NaN = gap
}

const css = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const ts = (ms: number) => Math.floor(ms / 1000) as UTCTimestamp;

/**
 * Candlestick chart with trade markers, built on TradingView Lightweight Charts
 * (Apache-2.0; the attribution logo stays on as the licence asks).
 */
export function CandleChart({ bars, trades = [], overlays = [], height = 360 }: { bars: Bar[]; trades?: Trade[]; overlays?: Overlay[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || bars.length === 0) return;
    const up = css("--accent");
    const down = css("--bad");
    const chart = createChart(el, {
      height,
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: css("--muted"), fontSize: 11 },
      grid: { vertLines: { color: css("--line") }, horzLines: { color: css("--line") } },
      rightPriceScale: { borderColor: css("--line") },
      timeScale: { borderColor: css("--line"), timeVisible: true },
      crosshair: { mode: 0 },
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: up,
      downColor: down,
      wickUpColor: up,
      wickDownColor: down,
      borderVisible: false,
    });
    candles.setData(bars.map((b) => ({ time: ts(b.time), open: b.open, high: b.high, low: b.low, close: b.close })));

    for (const o of overlays) {
      const line = chart.addSeries(LineSeries, { color: o.color, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, title: o.name });
      line.setData(bars.flatMap((b, i) => (Number.isFinite(o.values[i]) ? [{ time: ts(b.time), value: o.values[i] }] : [])));
    }

    const markers: SeriesMarker<UTCTimestamp>[] = [];
    for (const t of trades) {
      markers.push({ time: ts(t.entryTime), position: t.side === 1 ? "belowBar" : "aboveBar", shape: t.side === 1 ? "arrowUp" : "arrowDown", color: t.side === 1 ? up : down, text: t.side === 1 ? "L" : "S" });
      markers.push({ time: ts(t.exitTime), position: t.side === 1 ? "aboveBar" : "belowBar", shape: "circle", color: t.pnl >= 0 ? up : down, size: 0.6 });
    }
    markers.sort((a, b) => a.time - b.time);
    createSeriesMarkers(candles, markers);

    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, bars.length - 300), to: bars.length + 5 });
    return () => chart.remove();
  }, [bars, trades, overlays, height]);

  return <div ref={ref} style={{ height }} className="w-full" />;
}
