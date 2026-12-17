# Broker capability matrix

The source of truth is `src/lib/brokers/capabilities.ts`. A test fails if a planned platform is marked as supported.

| Platform | Status | Account | Positions | Orders | History | Place | Modify SL/TP | Close | Quotes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| QuantForge Paper | implemented | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| MetaTrader 5 | bridge required | ✓* | ✓* | ✓* | ✓* | ✓* | ✓* | ✓* | planned |
| MetaTrader 4 | planned | planned | planned | planned | planned | planned | planned | planned | planned |
| cTrader | planned | planned | … | | | | | | |
| Interactive Brokers | planned | planned | … | | | | | | |
| Binance | planned | planned | … | | | | | | |
| Bybit | planned | planned | … | | | | | | |

\* Implemented in the bridge EA, bridge service and client, and tested end to end against a simulated EA. They need the bridge deployed on HTTPS and the EA compiled and verified in a real terminal (see [MT5_BRIDGE.md](MT5_BRIDGE.md)).

**No connector exposes withdrawals, transfers or account-ownership changes**, and none ever will (`FORBIDDEN_OPERATIONS`).

## Authentication by platform

- **MT5 / MT4:** a bridge EA runs in the user's own terminal and pairs with a one-time code. The broker password stays in the terminal and is never sent to QuantForge. The EA then authenticates with a revocable per-terminal token.
- **cTrader:** OAuth 2.0 through the Open API.
- **Interactive Brokers:** Client Portal Web API, or TWS/IB Gateway run by the user. Third-party OAuth needs IBKR approval.
- **Binance / Bybit:** API keys with trading permission only. Keys that allow withdrawals are rejected. Keys are IP-whitelisted and stored encrypted.
