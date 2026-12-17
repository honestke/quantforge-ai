# Architecture

## Layout

- `src/app/(site)`: the public website, with its own header and footer.
- `src/app/(app)`: the app, with the sidebar: dashboard, Strategy Lab, workspace.
- `src/app/api/market/klines`: validated, cached access to market data.
- `src/app/actions`: server actions for sign-in and saved backtests.
- `src/proxy.ts`: refreshes the Supabase session on each request (does nothing if accounts are not configured).

## Libraries

- `src/lib/market`: the `Bar` type, Binance candles (paged backwards, still-forming candle dropped), the cached helper, synthetic data and indicators.
- `src/lib/backtest`: strategy definitions, the engine and optimisation.
  - The engine fills signals at the next bar's open, so there is no look-ahead.
  - It applies spread, slippage and fees, and checks stops before targets within a bar.
  - `costPreset` sets realistic costs for crypto spot or FX.
- `src/lib/news`: calendar types and news rules used by the engine's optional news filter.
- `src/lib/supabase`: server client and `currentUser()`.

## Data

Saved backtests live in Supabase Postgres (`supabase/migrations`), protected by row-level security.
