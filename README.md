# QuantForge AI

A unified quantitative trading platform. Traders write a strategy, backtest it, optimise it, check it with walk-forward analysis, forward-test it, run it on a paper account, and connect it to their own broker account. They keep control of the account and the money throughout.

> Trading involves substantial risk of loss. Nothing in this software is investment advice.

## What works today

| Module | Status | Where |
| --- | --- | --- |
| Real market data: Binance public spot candles (9 markets, 15m–1d, up to 5,000 bars), cached | Working | `src/lib/market/binance.ts`, `/api/market/klines` |
| Strategy Lab: real or synthetic data, candlestick chart with trade markers and indicators, buy-and-hold benchmark | Working | `src/app/strategy-lab`, `src/components/candle-chart.tsx` |
| Accounts and saved backtests (Supabase, row-level security) | Working once a Supabase project is configured | [docs/ACCOUNTS.md](docs/ACCOUNTS.md) |
| Backtesting engine: next-bar fills, spread, slippage, commission or % fees, ATR stops, take-profit, lot steps, leverage cap, long-only spot | Working | `src/lib/backtest/engine.ts` |
| Grid optimisation (risk-adjusted objective) and walk-forward analysis | Working | `src/lib/backtest/optimize.ts` |
| Pre-trade risk engine: daily loss, drawdown, risk per trade, size, open positions, instruments, sessions, kill switch | Working | `src/lib/risk/engine.ts` |
| Deployment lifecycle: draft → backtest → forward test → paper → live, explicit authorisation, emergency stop | Working | `src/lib/execution/deployment.ts` |
| Paper broker: market orders, SL/TP, margin, idempotent order IDs | Working | `src/lib/brokers/paper.ts` |
| Broker capability matrix | Working | `src/lib/brokers/capabilities.ts`, [docs/CAPABILITIES.md](docs/CAPABILITIES.md) |
| MT5 bridge: EA, bridge service, platform client (pairing, sync, orders, SL/TP, close, history, revocation) | Built and tested against a simulated EA; EA not yet compiled in a real terminal | `mql5/Experts/QuantForgeBridge.mq5`, `bridge/`, `src/lib/brokers/mt5-bridge.ts`, [docs/MT5_BRIDGE.md](docs/MT5_BRIDGE.md) |
| Economic calendar model, filters, surprise, timezone display | Working on sample data | `src/lib/news/calendar.ts` |
| News-aware trading rules (block, pause, reduce size, close), applied in backtests | Working | `src/lib/news/calendar.ts` |
| Copy-trading follower sizing (fixed, proportional, risk-based, allocation cap) | Working | `src/lib/copy/sizing.ts` |
| Performance evidence levels, risk-adjusted ranking, locked verified records | Working | `src/lib/performance/verification.ts` |
| Quantum Lab: QUBO portfolio selection; exact, greedy and simulated-annealing solvers | Working, classical hardware only | `src/lib/quantum/portfolio.ts` |
| Community, Marketplace, AI news assistant, billing, accounts | Planned | [docs/ROADMAP.md](docs/ROADMAP.md) |

Prices in the Strategy Lab and on the dashboard are **real** (Binance public market data, no key needed). The synthetic series is still available as a labelled demo mode. Calendar events are still **samples**, and the UI labels them that way.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # engine and bridge tests (vitest)
BRIDGE_ADMIN_TOKEN=<secret> npm run bridge   # MT5 bridge service on :8787
npm run typecheck
npm run build
```

Built with Next.js 16 (App Router, Cache Components), React 19, TypeScript and Tailwind CSS 4.

## Open-source components and data

- [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts): Apache-2.0. The TradingView attribution logo stays visible on charts, as the licence asks.
- [Supabase](https://github.com/supabase/supabase): Apache-2.0, Postgres-based auth and storage (optional).
- Market data: [Binance public market data API](https://developers.binance.com/docs/binance-spot-api-docs/rest-api) (`data-api.binance.vision`), credited in the UI.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Accounts and saved work](docs/ACCOUNTS.md)
- [Broker capability matrix](docs/CAPABILITIES.md)
- [MT5 bridge design](docs/MT5_BRIDGE.md)
- [Compliance and safety principles](docs/COMPLIANCE.md)
- [Roadmap](docs/ROADMAP.md)
