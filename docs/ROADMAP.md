# Roadmap

| Stage | Scope | Status |
| --- | --- | --- |
| 1 | Strategy Lab, backtesting, optimisation, walk-forward | **Engine done, real Binance data, candlestick charts, saved backtests.** Next: Pine Script import (parser for a supported subset), Python strategies run in a sandboxed worker, more data sources (stocks/FX from open providers) |
| 2 | MT5 integration and forward testing | **Bridge EA, bridge service and client built.** Next: compile and verify the EA on a demo account, deploy the bridge on HTTPS, pairing UI backed by accounts, forward-test scheduler |
| 3 | Paper trading and robot management | Paper broker, risk engine and lifecycle done. Next: persistence, workers, execution logs, notifications |
| 4 | Community and marketplace | Scoped (see app pages). Needs database, auth, payments and licensing |
| 5 | Economic calendar and news | Model, filters and rules done. Next: licensed calendar feed, historical events for backtests |
| 6 | AI research assistant | Not started. Must cite sources and label interpretation |
| 7 | Copy trading and authorised execution | Sizing logic done. Gated on legal review |
| 8 | Quantum Lab | QUBO and classical benchmarks done. Next: Qiskit Runtime / Braket connectors run from a Python worker |

## Cross-cutting work, next

- Teams and roles (basic accounts are done, on Supabase)
- Postgres schema and audit log
- Billing (plans in `src/lib/plans.ts`)
- Encrypted secrets storage
- Dashboard widget customisation
