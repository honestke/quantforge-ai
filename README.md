# QuantForge AI

Backtest trading strategies on real market history, with real costs, and keep every result.

## What works

| Feature | Where |
| --- | --- |
| Public website: home, features, FAQ, about | `src/app/(site)` |
| Chart workspace: KLineChart with 13 drawing tools, 27 indicators, 10 timeframes (1m to 1w), 24 crypto markets | `src/app/(app)/chart` |
| Chart replay: start at any date, play/pause/step, speeds, keyboard shortcuts; the chart never shows candles after the replay time | `src/app/(app)/chart/workspace.tsx` |
| Paper trading in replay: market orders, long and short, stop-loss and take-profit, sizing by units or risk % (fees and spread included), conservative intrabar rule | `src/lib/replay/session.ts` |
| Journal: every replay trade with notes and tags, win rate, profit factor, expectancy, R, drawdown, P&L by weekday | `src/app/(app)/journal` |
| Real market data from Binance public market data (9 markets, 15m to 1d, up to 5,000 bars), cached | `src/lib/market/binance.ts`, `/api/market/klines` |
| Strategy Lab: real or synthetic data, candlestick chart with trade markers, buy-and-hold benchmark | `src/app/(app)/strategy-lab` |
| Backtesting engine: next-bar fills, spread, slippage, fees, ATR stops, take-profit, lot steps, long-only spot | `src/lib/backtest/engine.ts` |
| Optimisation (grid search) and walk-forward | `src/lib/backtest/optimize.ts` |
| Accounts and saved backtests (Supabase, row-level security) | [docs/ACCOUNTS.md](docs/ACCOUNTS.md) |

Replay sessions and journal notes are stored in the browser (localStorage) for now; server storage comes with accounts. See [docs/ROADMAP.md](docs/ROADMAP.md).

## Run it

```
npm install
npm run dev
```

Checks: `npm test`, `npm run typecheck`, `npx eslint`, `npm run build`.

Built with Next.js 16 (App Router, Cache Components), React 19, TypeScript and Tailwind CSS 4.

## Open-source components and data

- [KLineChart](https://github.com/klinecharts/KLineChart): Apache-2.0, used for the chart workspace.
- [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts): Apache-2.0. The TradingView attribution logo stays visible on charts, as the licence asks.
- [Supabase](https://github.com/supabase/supabase): Apache-2.0, Postgres-based auth and storage (optional).
- Market data: [Binance public market data API](https://developers.binance.com/docs/binance-spot-api-docs/rest-api), credited in the UI.

## Docs

- [Architecture](docs/ARCHITECTURE.md)
- [Accounts and saved work](docs/ACCOUNTS.md)
- [Roadmap](docs/ROADMAP.md)

Backtests are hypothetical and do not predict future results. Nothing here is investment advice.
