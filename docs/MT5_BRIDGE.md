# MT5 bridge design

## Why a bridge

The `MetaTrader5` Python package controls an MT5 terminal running on the **same Windows machine**. It is not a remote API to brokers. MetaQuotes offers no general remote trading API either. To reach a user's MT5 account, QuantForge therefore needs code running inside a terminal the user controls.

## Components

1. **QuantForge Bridge EA (MQL5):** the user attaches it to one chart in their terminal, on their own PC or VPS. They allow `WebRequest` to the bridge URL and paste a one-time pairing code.
2. **Bridge service:** a WebSocket/HTTPS service that keeps one session per paired terminal. It queues signed instructions and stores account snapshots.
3. **`Mt5BridgeConnector`** (`src/lib/brokers/mt5-bridge.ts`): the platform's server-side client for the bridge service. It implements `BrokerConnector`.

## Pairing

1. The user clicks **Connect MT5** and receives a short-lived pairing code.
2. The EA sends the code, together with the terminal's account number, server and company name.
3. The service issues a per-terminal token. The EA stores it in the terminal's global variables. The token is revocable from QuantForge at any time.
4. The broker login and password never leave the terminal.

## Protocol (EA ↔ service)

| Direction | Message | Content |
| --- | --- | --- |
| EA → service | `snapshot` (every 1–5 s) | balance, equity, margin, free margin, positions, pending orders |
| EA → service | `history` (on request) | deals within a date range |
| service → EA | `instruction` | `{id, clientOrderId, kind: open/modify/close, symbol, side, volume, sl, tp, expiresAt, signature}` |
| EA → service | `ack` | `{id, ok, ticket, fillPrice, error}` |

Safeguards:

- The EA rejects instructions that are expired or whose signature fails.
- `clientOrderId` goes into the order comment and is checked before sending, so a retry cannot open a duplicate.
- The EA enforces local limits (maximum lots, allowed symbols) as a second line of defence.
- The EA has no code path for withdrawals or transfers. MQL5 cannot perform them anyway.
- If the connection is lost, the EA stops opening positions. It never closes positions unless the user configures that.

## Volume conversion

QuantForge works in units. The EA converts units to lots using `SYMBOL_TRADE_CONTRACT_SIZE`, then rounds to `SYMBOL_VOLUME_STEP` within `SYMBOL_VOLUME_MIN` and `SYMBOL_VOLUME_MAX`.

## Status

Built: the client interface. Still to build: the EA and the bridge service.
