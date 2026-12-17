# QuantForge AI

Backtest trading strategies on real market history, with real costs, and keep every result.

## What works

| Feature | Where |
| --- | --- |
| Public website: home, features, pricing, FAQ, about | `src/app/(site)` |
| Real market data from Binance public market data (9 markets, 15m to 1d, up to 5,000 bars), cached | `src/lib/market/binance.ts`, `/api/market/klines` |
| Strategy Lab: real or synthetic data, candlestick chart with trade markers, buy-and-hold benchmark | `src/app/(app)/strategy-lab` |
| Backtesting engine: next-bar fills, spread, slippage, fees, ATR stops, take-profit, lot steps, long-only spot | `src/lib/backtest/engine.ts` |
| Optimisation (grid search) and walk-forward | `src/lib/backtest/optimize.ts` |
| Accounts and saved backtests (Supabase, row-level security) | [docs/ACCOUNTS.md](docs/ACCOUNTS.md) |

Coming next: chart replay, a trading journal, and running your own Pine Script strategies. See [docs/ROADMAP.md](docs/ROADMAP.md).

## Run it

```
npm install
npm run dev
```

Checks: `npm test`, `npm run typecheck`, `npx eslint`, `npm run build`.

Built with Next.js 16 (App Router, Cache Components), React 19, TypeScript and Tailwind CSS 4.

## Open-source components and data

- [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts): Apache-2.0. The TradingView attribution logo stays visible on charts, as the licence asks.
- [Supabase](https://github.com/supabase/supabase): Apache-2.0, Postgres-based auth and storage (optional).
- Market data: [Binance public market data API](https://developers.binance.com/docs/binance-spot-api-docs/rest-api), credited in the UI.

## Docs

- [Architecture](docs/ARCHITECTURE.md)
- [Accounts and saved work](docs/ACCOUNTS.md)
- [Roadmap](docs/ROADMAP.md)

Backtests are hypothetical and do not predict future results. Nothing here is investment advice.
