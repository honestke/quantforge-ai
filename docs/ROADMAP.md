# Roadmap

Goal: an original platform for replaying historical markets, practising trades, testing strategies and reviewing performance. No pricing or billing features.

## Milestone 1: chart, replay and journal (done)

- Chart workspace with drawing tools, indicators and timeframes (KLineChart, Apache-2.0).
- Replay from any date with play, pause, step and speed controls. The chart only receives candles up to the replay time.
- Paper trading: market orders, long and short, stop-loss and take-profit, sizing by units or risk %.
  - Stop and target fills use a conservative rule: if one bar touches both, the stop fills first. A gap through a level fills at the open.
- Journal with notes, tags and core statistics.

## Milestone 2: replay depth

- Step backward and jump to a date, trading session or news event.
- Higher-timeframe candles built only from lower-timeframe data that has already elapsed.
- Multiple synchronised chart panes on one replay clock.
- Long and short risk-reward position tools.
- Saving drawings and indicator settings with the session.
- Server-side replay cursor so the browser never receives future candles.

## Milestone 3: execution engine

- Limit and stop orders.
- Configurable slippage, commission and swap.
- Margin, used and free margin, and a documented stop-out model.
- Order, fill and account event history.
- Bid/ask-aware fills where the data has them.

## Milestone 4: journal and analytics

- Server-side storage: Postgres for app data, and a columnar or time-series store for market history.
- CSV import with field mapping, preview, validation and duplicate detection. Imported trades are kept separate from simulated ones.
- Statistics by hour, market session, instrument and setup.
- MAE and MFE.
- Monte Carlo analysis with a seed.

## Milestone 5: rules, integrations, scripting

- Evaluation rules as configurable data: daily loss, trailing drawdown, profit target, minimum days, consistency. Each rule has an audit trail.
- Broker adapters, starting with a mock adapter.
- A restricted scripting language run in a sandboxed worker. Partial Pine-style syntax, disabled by default until the sandbox is proven.

## Milestone 6: operations

- Containers, environment configuration, migrations, backups, health checks, logging and metrics.

## Data

- Crypto: Binance public market data. Live now.
- Forex, futures and indices: need a licensed or permitted source. Sample data with a labelled mock provider will come first.
