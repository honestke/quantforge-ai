"use client";

import type { Chart, KLineData, Period } from "klinecharts";
import type { Bar } from "@/lib/market/data";
import type { ClosedTrade, Position } from "@/lib/replay/session";

/**
 * Thin wrapper around KLineChart (Apache-2.0). The library touches `window`
 * at import time, so it is loaded only in the browser.
 */

export const DRAWING_TOOLS = [
  { name: "segment", label: "Trend line", icon: "╱" },
  { name: "rayLine", label: "Ray", icon: "↗" },
  { name: "straightLine", label: "Extended line", icon: "⟋" },
  { name: "horizontalStraightLine", label: "Horizontal line", icon: "━" },
  { name: "horizontalRayLine", label: "Horizontal ray", icon: "⟶" },
  { name: "verticalStraightLine", label: "Vertical line", icon: "┃" },
  { name: "parallelStraightLine", label: "Parallel channel", icon: "⫽" },
  { name: "priceChannelLine", label: "Price channel", icon: "≡" },
  { name: "fibonacciLine", label: "Fibonacci retracement", icon: "𝑓" },
  { name: "qfRectangle", label: "Rectangle", icon: "▭" },
  { name: "priceLine", label: "Price label", icon: "$" },
  { name: "simpleAnnotation", label: "Note", icon: "✎" },
  { name: "brush", label: "Brush", icon: "〰" },
] as const;

export const MAIN_INDICATORS = ["MA", "EMA", "SMA", "BOLL", "SAR", "BBI"] as const;
export const SUB_INDICATORS = ["VOL", "MACD", "RSI", "KDJ", "CCI", "DMI", "OBV", "WR", "TRIX", "MTM", "ROC", "AO", "PSY", "BIAS", "EMV", "VR", "CR", "BRAR", "DMA", "PVT", "AVP"] as const;

const PERIODS: Record<string, Period> = {
  "1m": { type: "minute", span: 1 },
  "5m": { type: "minute", span: 5 },
  "15m": { type: "minute", span: 15 },
  "30m": { type: "minute", span: 30 },
  "1h": { type: "hour", span: 1 },
  "2h": { type: "hour", span: 2 },
  "4h": { type: "hour", span: 4 },
  "12h": { type: "hour", span: 12 },
  "1d": { type: "day", span: 1 },
  "1w": { type: "week", span: 1 },
};

const toK = (b: Bar): KLineData => ({ timestamp: b.time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume });

export function precisionFor(price: number) {
  if (price >= 1000) return 2;
  if (price >= 10) return 3;
  if (price >= 1) return 4;
  if (price >= 0.01) return 6;
  return 8;
}

let registered = false;

export interface ChartHandle {
  chart: Chart;
  setData(symbol: string, interval: string, bars: Bar[]): void;
  append(bar: Bar): void;
  drawTrades(positions: Position[], trades: ClosedTrade[]): void;
  startDrawing(tool: string, magnet: boolean): void;
  clearDrawings(): void;
  toggleIndicator(name: string, main: boolean, on: boolean): void;
  dispose(): void;
}

export async function createChartHandle(el: HTMLElement): Promise<ChartHandle> {
  const k = await import("klinecharts");
  if (!registered) {
    k.registerOverlay({
      name: "qfRectangle",
      totalStep: 3,
      needDefaultPointFigure: true,
      needDefaultXAxisFigure: true,
      needDefaultYAxisFigure: true,
      createPointFigures: ({ coordinates }) => {
        if (coordinates.length < 2) return [];
        const [a, b] = coordinates;
        return [
          {
            type: "polygon",
            attrs: { coordinates: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }] },
            styles: { style: "stroke_fill", color: "rgba(76,141,255,0.12)", borderColor: "#4c8dff", borderSize: 1 },
          },
        ];
      },
    });
    registered = true;
  }

  // Each handle gets its own element, so a disposed handle never touches another one.
  const host = document.createElement("div");
  host.style.cssText = "position:absolute;inset:0";
  el.appendChild(host);
  const chart = k.init(host, { styles: "dark", timezone: "Etc/UTC" });
  if (!chart) throw new Error("Chart failed to start");
  chart.setStyles({
    grid: { horizontal: { color: "#1a2533" }, vertical: { color: "#1a2533" } },
    candle: {
      bar: {
        upColor: "#3fb68b", downColor: "#e5534b", noChangeColor: "#8b9bb0",
        upBorderColor: "#3fb68b", downBorderColor: "#e5534b", noChangeBorderColor: "#8b9bb0",
        upWickColor: "#3fb68b", downWickColor: "#e5534b", noChangeWickColor: "#8b9bb0",
      },
    },
    xAxis: { axisLine: { color: "#223041" }, tickText: { color: "#8b9bb0" } },
    yAxis: { axisLine: { color: "#223041" }, tickText: { color: "#8b9bb0" } },
    separator: { color: "#223041" },
  });

  let data: KLineData[] = [];
  let push: ((d: KLineData) => void) | null = null;
  chart.setDataLoader({
    getBars: ({ type, callback }) => callback(type === "init" ? data : [], false),
    subscribeBar: ({ callback }) => {
      push = callback;
    },
    unsubscribeBar: () => {
      push = null;
    },
  });

  const handle: ChartHandle = {
    chart,
    setData(symbol, interval, bars) {
      data = bars.map(toK);
      const last = bars[bars.length - 1]?.close ?? 1;
      chart.setSymbol({ ticker: symbol, pricePrecision: precisionFor(last), volumePrecision: 2 });
      chart.setPeriod(PERIODS[interval] ?? PERIODS["1h"]);
      chart.resetData();
    },
    append(bar) {
      data.push(toK(bar));
      if (push) push(toK(bar));
      else chart.resetData();
    },
    drawTrades(positions, trades) {
      chart.removeOverlay({ groupId: "trades" });
      const line = (value: number, color: string, ts: number, dashed = true) =>
        chart.createOverlay({
          name: "horizontalRayLine",
          groupId: "trades",
          lock: true,
          points: [{ timestamp: ts, value }],
          styles: { line: { color, style: dashed ? "dashed" : "solid", size: 1 } },
        });
      for (const p of positions) {
        line(p.entryPrice, "#4c8dff", p.entryTime, false);
        if (p.stop !== undefined) line(p.stop, "#e5534b", p.entryTime);
        if (p.target !== undefined) line(p.target, "#3fb68b", p.entryTime);
        chart.createOverlay({ name: "simpleAnnotation", groupId: "trades", lock: true, points: [{ timestamp: p.entryTime, value: p.entryPrice }], extendData: p.side === 1 ? "Buy" : "Sell" });
      }
      for (const t of trades.slice(-60)) {
        chart.createOverlay({
          name: "segment",
          groupId: "trades",
          lock: true,
          points: [
            { timestamp: t.entryTime, value: t.entryPrice },
            { timestamp: t.exitTime, value: t.exitPrice },
          ],
          styles: { line: { color: t.pnl >= 0 ? "#3fb68b" : "#e5534b", style: "dashed", size: 2 } },
        });
      }
    },
    startDrawing(tool, magnet) {
      let extendData: string | undefined;
      if (tool === "simpleAnnotation") {
        const text = window.prompt("Note text");
        if (!text) return;
        extendData = text.slice(0, 80);
      }
      chart.createOverlay({ name: tool, groupId: "draw", mode: magnet ? "weak_magnet" : "normal", extendData });
    },
    clearDrawings() {
      chart.removeOverlay({ groupId: "draw" });
    },
    toggleIndicator(name, main, on) {
      if (on) chart.createIndicator(main ? { name, paneId: "candle_pane" } : name, main);
      else chart.removeIndicator(main ? { name, paneId: "candle_pane" } : { name });
    },
    dispose() {
      k.dispose(host);
      host.remove();
    },
  };
  return handle;
}
