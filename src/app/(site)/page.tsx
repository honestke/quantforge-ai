import Link from "next/link";
import { Suspense } from "react";
import { CandleChart } from "@/components/candle-chart";
import { CtaBand, Section, StatusPill } from "@/components/site";
import { fmt } from "@/components/ui";
import { costPreset, runBacktest } from "@/lib/backtest/engine";
import { defaultParams, maCrossover } from "@/lib/backtest/strategies";
import { BINANCE_SYMBOLS } from "@/lib/market/binance";
import { getBinanceBars } from "@/lib/market/cached";
import type { Bar } from "@/lib/market/data";
import { FEATURES } from "@/lib/site-content";

const STEPS = [
  { n: "01", title: "Build", body: "Pick a strategy and set its rules with sliders. No code needed." },
  { n: "02", title: "Backtest", body: "Run it on years of real candles with fees, spread and slippage." },
  { n: "03", title: "Stress-test", body: "Optimise, then walk it forward on data it has never seen." },
  { n: "04", title: "Go live, carefully", body: "Forward test, paper trade, then trade through your own broker with hard limits." },
];

const PRINCIPLES = [
  { title: "Real data, clearly labelled", body: "Real candles by default. Anything synthetic or sample says so on screen." },
  { title: "No look-ahead", body: "Signals fill at the next bar's open, so a backtest can't peek at the future." },
  { title: "Costs included", body: "Every fill pays spread, slippage and fees. No frictionless fantasy curves." },
  { title: "You keep custody", body: "Your money stays with your broker. Withdrawals are blocked in code." },
];

export default function Home() {
  return (
    <>
      <div className="border-b border-line bg-[radial-gradient(ellipse_at_top_left,rgba(63,182,139,0.14),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(76,141,255,0.10),transparent_50%)]">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 sm:py-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1 text-xs text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Free while in beta
            </div>
            <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
              Prove your strategy on <span className="text-accent">real market history</span> before you risk a cent.
            </h1>
            <p className="mt-5 text-lg text-muted">
              Build a strategy, backtest it on years of real candles with real costs, stress-test it on unseen data, and only then let it trade through your own broker.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/strategy-lab" className="rounded-md bg-accent px-5 py-3 font-medium text-bg hover:opacity-90">Start backtesting, free</Link>
              <Link href="/features" className="rounded-md border border-line px-5 py-3 hover:border-text/40">See how it works</Link>
            </div>
            <p className="mt-4 text-xs text-muted">No sign-up needed to run a backtest.</p>
          </div>
          <Suspense fallback={<ShowcaseFrame><div className="grid h-[300px] place-items-center text-sm text-muted">Loading real BTC candles…</div></ShowcaseFrame>}>
            <Showcase />
          </Suspense>
        </div>
      </div>

      <div className="border-b border-line bg-panel/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-5 text-sm text-muted">
          <span className="text-xs uppercase tracking-[0.18em]">Markets today</span>
          {BINANCE_SYMBOLS.map((s) => (
            <span key={s.symbol} className="num text-text/80">{s.symbol.replace("USDT", "/USDT")}</span>
          ))}
          <span className="text-xs">· FX and stocks coming</span>
        </div>
      </div>

      <Section eyebrow="Everything in one place" title="From first idea to live trading" sub="Each module plugs into the next, so a strategy can move from test to trade without changing tools.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.slice(0, 9).map((f) => (
            <Link key={f.id} href={`/features#${f.id}`} className="group rounded-xl border border-line bg-panel p-5 transition hover:border-accent/40">
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-medium">{f.name}</h3>
                <StatusPill status={f.status} />
              </div>
              <p className="mt-2 text-sm text-muted">{f.tagline}</p>
              <span className="mt-4 inline-block text-xs text-accent-2 group-hover:underline">Learn more →</span>
            </Link>
          ))}
        </div>
      </Section>

      <div className="border-y border-line bg-panel/50">
        <Section eyebrow="How it works" title="Four steps, no shortcuts">
          <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <li key={s.n}>
                <div className="num text-sm text-accent">{s.n}</div>
                <div className="mt-2 font-medium">{s.title}</div>
                <p className="mt-1 text-sm text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </Section>
      </div>

      <Section eyebrow="Built to be honest" title="A backtest is only useful if you can trust it" sub="Many trading tools show perfect equity curves. We would rather show you the truth, including when buy-and-hold wins.">
        <div className="grid gap-4 sm:grid-cols-2">
          {PRINCIPLES.map((p) => (
            <div key={p.title} className="rounded-xl border border-line p-5">
              <div className="font-medium">{p.title}</div>
              <p className="mt-1 text-sm text-muted">{p.body}</p>
            </div>
          ))}
        </div>
      </Section>

      <CtaBand />
    </>
  );
}

function ShowcaseFrame({ children, foot }: { children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-panel p-4 shadow-2xl shadow-black/40">
      <div className="mb-3 flex items-center justify-between text-xs text-muted">
        <span>Live example · MA crossover on BTC/USDT, daily</span>
        <span className="rounded border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-accent">Real data</span>
      </div>
      {children}
      {foot}
    </div>
  );
}

async function Showcase() {
  let bars: Bar[];
  try {
    bars = (await getBinanceBars("BTCUSDT", "1d", 1000)).bars;
  } catch {
    bars = [];
  }
  if (bars.length < 200) {
    return (
      <ShowcaseFrame>
        <div className="grid h-[300px] place-items-center text-sm text-muted">Market data is unavailable right now. Try the Strategy Lab.</div>
      </ShowcaseFrame>
    );
  }
  const r = runBacktest(bars, maCrossover, defaultParams(maCrossover), {
    initialCapital: 10_000,
    symbol: "BTCUSDT",
    ...costPreset("crypto-spot", bars[bars.length - 1].close),
  });
  const overlays = (maCrossover.overlays?.(bars, defaultParams(maCrossover)) ?? []).map((o, i) => ({ ...o, color: ["#4c8dff", "#e0a43a"][i % 2] }));
  const buyHold = (bars[bars.length - 1].close / bars[0].open - 1) * 100;
  const m = r.metrics;
  const stats = [
    { label: "Strategy", value: fmt.pct(m.returnPct), tone: m.returnPct >= 0 ? "text-accent" : "text-bad" },
    { label: "Buy & hold", value: fmt.pct(buyHold), tone: "text-text" },
    { label: "Max drawdown", value: fmt.pct(m.maxDrawdownPct), tone: "text-warn" },
    { label: "Trades", value: String(m.trades), tone: "text-text" },
  ];
  return (
    <ShowcaseFrame
      foot={
        <>
          <div className="mt-3 grid grid-cols-4 gap-3 border-t border-line pt-3">
            {stats.map((s) => (
              <div key={s.label}>
                <div className="text-[11px] text-muted">{s.label}</div>
                <div className={`num text-base ${s.tone}`}>{s.value}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-muted">
            {bars.length} daily candles to {new Date(bars[bars.length - 1].time).toISOString().slice(0, 10)}, 0.1% fee per side, long only. Hypothetical result; not a forecast.
          </p>
        </>
      }
    >
      <CandleChart bars={bars} trades={r.trades} overlays={overlays} height={300} />
    </ShowcaseFrame>
  );
}
