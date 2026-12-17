import type { Status } from "@/components/site";

export interface Feature {
  id: string;
  name: string;
  tagline: string;
  status: Status;
  href: string;
  points: string[];
}

/** Product features as described on the public site. Status must match what the app really does. */
export const FEATURES: Feature[] = [
  {
    id: "backtesting",
    name: "Backtesting on real history",
    tagline: "Years of real candles, realistic costs, and no look-ahead.",
    status: "live",
    href: "/strategy-lab",
    points: [
      "Real candles for BTC, ETH, SOL and six more markets, 15-minute to daily, up to 5,000 bars",
      "Fees, spread and slippage on every fill; trades fill at the next bar's open",
      "Candlestick chart with every entry and exit marked, plus a buy-and-hold benchmark",
      "Moving-average crossover, RSI mean reversion and breakout strategies, with live sliders",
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
      "Ignores runs with too few trades to mean anything",
    ],
  },
  {
    id: "workspace",
    name: "Saved workspace",
    tagline: "Keep every test you run, and reopen it in one click.",
    status: "live",
    href: "/workspace",
    points: ["Save the full setup and results of any backtest", "Reopen it in the lab to rerun it on current data", "Saved results are a fixed record and cannot be edited"],
  },
  {
    id: "replay",
    name: "Chart replay",
    tagline: "Go back to any date and trade the chart candle by candle.",
    status: "live",
    href: "/chart",
    points: [
      "Pick any date and the chart is cut there, so you never see what comes next",
      "Play, pause, step one candle, and five speeds; keyboard shortcuts",
      "Buy or sell with stop-loss and take-profit; size by units or by risk %",
      "13 drawing tools, 27 indicators and 10 timeframes from 1 minute to weekly",
    ],
  },
  {
    id: "journal",
    name: "Trading journal",
    tagline: "A record of every trade, so you learn what your strategy really does.",
    status: "live",
    href: "/journal",
    points: ["Every replay trade with entry, exit, result and R multiple", "Your notes and tags on each trade, with filters", "Win rate, profit factor, expectancy, drawdown and results by weekday"],
  },
  {
    id: "scripts",
    name: "Your own Pine Script strategies",
    tagline: "Bring your own code and backtest it here.",
    status: "planned",
    href: "/strategy-lab",
    points: ["Paste a Pine Script strategy or indicator", "Run it on the chart and in the backtester", "Starts with the most-used parts of the language"],
  },
];

export const FAQ: { q: string; a: string }[] = [
  {
    q: "Is the market data real?",
    a: "Yes. The Strategy Lab and dashboard use real candles from Binance's public market data, from 15-minute bars to daily. A synthetic data mode is also available, and it is always labelled.",
  },
  {
    q: "Do I need an account to try it?",
    a: "No. You can run backtests, optimise and walk-forward without signing up. An account lets you save backtests to your workspace.",
  },
  {
    q: "How realistic are the backtests?",
    a: "Trades fill at the next bar's open, so a signal can never use prices it could not have seen. Every fill pays spread, slippage and fees: 0.1% per side, no leverage and no short selling on crypto spot. Backtests are still hypothetical and do not predict future results.",
  },
  {
    q: "Which markets can I test?",
    a: "Nine crypto markets today, including BTC, ETH, SOL and gold-backed PAXG. Forex, gold and indices are planned.",
  },
  {
    q: "Can I use my own Pine Script?",
    a: "Not yet. Running your own Pine Script strategies is on the way, starting with the most-used parts of the language.",
  },
];
