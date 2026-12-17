# Architecture

QuantForge is one application with shared accounts, risk, audit and data services. Modules are not separate apps.

```
                         ┌───────────────────────────────┐
                         │        Next.js web app        │
                         │ Dashboard · Lab · Robots · …  │
                         └──────────────┬────────────────┘
                                        │
     ┌──────────────┬──────────────┬────┴─────────┬───────────────┬──────────────┐
     │ Strategy &   │ Execution    │ News         │ Community &   │ Research     │
     │ backtesting  │ (robots)     │ intelligence │ marketplace   │ (Quantum Lab)│
     └──────┬───────┴──────┬───────┴──────┬───────┴───────┬───────┴──────┬───────┘
            │              │              │               │              │
     ┌──────┴──────────────┴──────────────┴───────────────┴──────────────┴──────┐
     │   Unified security, accounts & risk: auth, permissions, billing,         │
     │   risk engine, audit log                                                 │
     └──────┬───────────────────────────────┬───────────────────────────────────┘
            │                               │
   ┌────────┴─────────┐           ┌─────────┴─────────────┐
   │ Broker connectors│           │ Data providers        │
   │ paper · MT5 · …  │           │ prices · calendar ·   │
   └──────────────────┘           │ news (licensed only)  │
                                  └───────────────────────┘
```

## Code layout

```
src/lib/
  market/        Bar type, synthetic series, indicators (SMA, EMA, RSI, ATR)
  backtest/      strategies, event-driven engine, grid search, walk-forward
  risk/          pre-trade risk checks
  execution/     deployment lifecycle state machine
  brokers/       connector interface, capability matrix, paper broker, MT5 bridge client
  news/          calendar model, filters, news-aware rules, sample events
  copy/          follower position sizing
  performance/   evidence levels, ranking, record locking
  quantum/       QUBO formulation, classical and quantum-inspired solvers, provider interface
  plans.ts       subscription tiers (defaults; admin-configurable)
src/app/         one route per module
tests/           engine tests
```

## Order path

Every order follows the same path, whatever its origin (own robot, purchased robot, copy trading, authorised provider):

1. A strategy emits a signal.
2. News rules (`evaluateNewsRules`) may block, pause, resize or close.
3. The risk engine (`checkOrder`) applies the account owner's limits. It may reduce the size, reject the order, or halt the deployment.
4. The deployment must be in `paper`, or in `live` with an unexpired authorisation (`isLiveAuthorized`).
5. The connector receives an `OrderRequest` with an idempotency key.
6. The fill, any rejection, and every state change go to the audit log.

## Environments

Backtest, forward test, paper and live are separate stages. `transition()` refuses skips, and only the account owner can authorise live trading. Emergency stop works from any stage.

## Next backend pieces

- Postgres (users, strategies, deployments, audit log, performance records), with row-level security
- Job workers for backtests, optimisation and forward tests (queue-based)
- Secrets: broker tokens and API keys encrypted with a KMS-managed key, never shown back to the browser
- MT5 bridge service (WebSocket) and the bridge EA
- Licensed market-data and calendar ingestion
