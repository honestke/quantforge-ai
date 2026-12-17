import type { Status } from "@/components/site";

export interface Feature {
  id: string;
  name: string;
  tagline: string;
  status: Status;
  href: string;
  points: string[];
}

/** Product modules as described on the public site. Status must match what the app really does. */
export const FEATURES: Feature[] = [
  {
    id: "backtesting",
    name: "Backtesting on real history",
    tagline: "Years of real candles, realistic costs, and no look-ahead.",
    status: "live",
    href: "/strategy-lab",
    points: [
      "Real spot candles for BTC, ETH, SOL and six more markets, 15-minute to daily, up to 5,000 bars",
      "Fees, spread and slippage on every fill; trades fill at the next bar's open",
      "Candlestick chart with every entry and exit marked, plus a buy-and-hold benchmark",
      "Moving-average crossover, RSI mean reversion and breakout strategies, with live parameter sliders",
    ],
  },
  {
    id: "optimisation",
    name: "Optimisation and walk-forward",
    tagline: "Find settings that work, then check they still work on unseen data.",
    status: "live",
    href: "/strategy-lab",
    points: [
      "Grid search across every parameter combination",
      "Walk-forward testing: tune on one window, test on the next, repeat",
      "Ranks by risk-adjusted return and ignores runs with too few trades",
    ],
  },
  {
    id: "workspace",
    name: "Saved workspace",
    tagline: "Keep every test you run, and reopen it in one click.",
    status: "live",
    href: "/workspace",
    points: [
      "Save the full setup and results of any backtest",
      "Reopen it in the lab to rerun it on current data",
      "Saved results are a fixed record: they cannot be edited afterwards",
    ],
  },
  {
    id: "robots",
    name: "Robots with hard risk limits",
    tagline: "A strategy earns its way to live trading.",
    status: "partial",
    href: "/robots",
    points: [
      "Lifecycle: backtest, then forward test, then paper, then live",
      "Live trading stays locked until a strategy has 30+ backtest trades and 14+ days of forward testing",
      "Risk engine checks every order against size, open-position, per-trade risk, daily-loss and drawdown limits",
      "One emergency stop halts everything",
    ],
  },
  {
    id: "brokers",
    name: "Connect your broker",
    tagline: "Your money stays in your account. We can never withdraw it.",
    status: "partial",
    href: "/brokers",
    points: [
      "Built-in paper account for practice with live-moving prices",
      "MetaTrader 5 via our bridge Expert Advisor (in testing)",
      "cTrader, Interactive Brokers, Binance and Bybit are on the roadmap",
      "Withdrawals and transfers are blocked in code, not just by policy",
    ],
  },
  {
    id: "news",
    name: "News-aware trading",
    tagline: "Stay out of the market when big news hits.",
    status: "partial",
    href: "/news",
    points: [
      "Economic calendar view with impact, forecast and surprise",
      "Rules that block new entries around high-impact events",
      "Live calendar feed needs a licensed data source and is coming; the demo uses sample events",
    ],
  },
  {
    id: "copy",
    name: "Copy trading",
    tagline: "Follow a strategy on your own terms.",
    status: "partial",
    href: "/copy-trading",
    points: [
      "Follower-side sizing: fixed, proportional to equity, or by risk",
      "Your own caps on size and open positions",
      "Signal sharing between accounts is coming",
    ],
  },
  {
    id: "verification",
    name: "Verified performance",
    tagline: "Know whether a track record is backtested, simulated or real.",
    status: "live",
    href: "/verification",
    points: [
      "Every result is labelled: backtested, forward-tested, demo or broker-verified",
      "Broker-verified records cannot be edited",
      "Rankings weigh drawdown and history length, not just returns",
    ],
  },
  {
    id: "quantum",
    name: "Quantum Lab",
    tagline: "Portfolio selection framed as an optimisation problem, honestly benchmarked.",
    status: "live",
    href: "/quantum",
    points: [
      "Pick assets by return, risk and correlation as a QUBO problem",
      "Solved exactly, greedily and by simulated annealing, and compared",
      "Runs on classical hardware today; no quantum advantage is claimed",
    ],
  },
  {
    id: "community",
    name: "Community and marketplace",
    tagline: "Share ideas, publish tools, and sell strategies.",
    status: "planned",
    href: "/community",
    points: ["Forum and groups with moderation", "Free and paid strategies, indicators and robots", "Licence management for sellers"],
  },
];

export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is the market data real?",
    a: "Yes. The Strategy Lab and dashboard use real spot candles from Binance's public market data, from 15-minute bars to daily. A synthetic data mode is also available, and it is always labelled.",
  },
  {
    q: "Do I need an account to try it?",
    a: "No. You can run backtests, optimise and walk-forward without signing up. An account lets you save backtests to your workspace.",
  },
  {
    q: "How realistic are the backtests?",
    a: "Trades fill at the next bar's open, so a signal can never use prices it could not have seen. Every fill pays spread, slippage and fees. Crypto spot tests use a 0.1% fee per side, no leverage and no short selling. Backtests are still hypothetical and do not predict future results.",
  },
  {
    q: "Can QuantForge take money from my broker account?",
    a: "No. Connections can read your account and place or close trades you have authorised. Withdrawals and transfers are not possible, and the code refuses them.",
  },
  {
    q: "Which brokers are supported?",
    a: "A built-in paper account works today. MetaTrader 5 connects through our bridge Expert Advisor, which is in testing. cTrader, Interactive Brokers, Binance and Bybit are on the roadmap.",
  },
  {
    q: "When can a robot trade live?",
    a: "Only after it passes the lifecycle: at least 30 trades in backtesting and 14 days of forward testing, then paper trading. A risk engine checks every order, and one emergency stop halts everything.",
  },
  {
    q: "Is the Quantum Lab real quantum computing?",
    a: "It frames portfolio selection as a QUBO problem, the format quantum annealers use, and solves it with classical methods so results can be compared. No quantum hardware is connected and no quantum advantage is claimed.",
  },
  {
    q: "What does it cost?",
    a: "Payments are not switched on yet. While QuantForge is in beta, everything in the app is free to use. The pricing page shows the planned plans.",
  },
];
