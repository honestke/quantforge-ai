# MT5 bridge

## Why a bridge

The `MetaTrader5` Python package controls an MT5 terminal on the **same Windows machine**. It is not a remote API to brokers, and MetaQuotes has no general remote trading API. To reach a user's MT5 account, QuantForge needs code running inside a terminal the user controls. That code is the bridge EA.

```
User's MT5 terminal (PC or VPS)              QuantForge
┌──────────────────────────────┐   HTTPS   ┌──────────────────┐   HTTPS    ┌────────────────────┐
│ QuantForgeBridge EA (MQL5)   │ ───────▶ │ Bridge service   │ ◀──────── │ Platform           │
│ polls every 2 s, executes,   │ ◀─────── │ bridge/          │ ────────▶ │ Mt5BridgeConnector │
│ acknowledges                 │           └──────────────────┘            └────────────────────┘
└──────────────────────────────┘
```

The EA only makes **outbound** requests, so no ports need opening on the user's machine. The broker login and password never leave the terminal.

## Components

| Part | File | Status |
| --- | --- | --- |
| Bridge EA | `mql5/Experts/QuantForgeBridge.mq5` | Written. **Not yet compiled or run in a real terminal** (no MT5 install on the build machine) |
| Bridge service | `bridge/` (Node 24, no dependencies) | Built; tested end to end against a simulated EA (`tests/bridge.test.ts`) |
| Platform client | `src/lib/brokers/mt5-bridge.ts` (`Mt5Bridge`, `Mt5BridgeConnector`) | Built; covered by the same tests |

## Running the bridge service

```bash
BRIDGE_ADMIN_TOKEN=<random secret, 24+ chars> npm run bridge
```

| Variable | Default | |
| --- | --- | --- |
| `BRIDGE_ADMIN_TOKEN` | required | The platform sends this as `MT5_BRIDGE_TOKEN` |
| `BRIDGE_PORT` | `8787` | |
| `BRIDGE_HOST` | `127.0.0.1` | Put a TLS reverse proxy (Caddy, nginx) in front and serve it on HTTPS |
| `BRIDGE_DATA_FILE` | `bridge/.data/bridge.json` | Paired terminals. Holds only token **hashes** |

The platform needs `MT5_BRIDGE_URL` (the public HTTPS address) and `MT5_BRIDGE_TOKEN`.

It runs as one long-lived process. Queued instructions live in memory: a restart drops anything in flight (those orders come back as failed or pending), while pairings survive. It is not designed for serverless hosting.

## Connecting an account (user steps)

1. In QuantForge, open **Connect Broker → MetaTrader 5**. The app calls `Mt5Bridge.createPairingCode(userId)` and shows an 8-character code, valid for 10 minutes and usable once.
2. Copy `QuantForgeBridge.mq5` into the terminal's `MQL5/Experts` folder (*File → Open Data Folder*). Open it in MetaEditor and press **Compile**.
3. In MT5: *Tools → Options → Expert Advisors*. Tick **Allow algorithmic trading** and **Allow WebRequest for listed URL**, then add the bridge URL.
4. Attach the EA to any one chart. Set `InpBridgeUrl` and `InpPairingCode`, and tick *Allow Algo Trading* in the EA's Common tab.
5. The EA pairs, saves its token to `MQL5/Files/QuantForge/bridge_<login>.dat`, and starts syncing. The account appears in QuantForge within a few seconds.

To disconnect, revoke the terminal in QuantForge (`Mt5Bridge.revoke`). The EA gets HTTP 401 on its next sync, deletes its token, and stops. Removing the EA from the chart also stops everything.

## EA inputs

| Input | Default | Purpose |
| --- | --- | --- |
| `InpBridgeUrl` | — | Bridge address |
| `InpPairingCode` | — | First run only |
| `InpSyncSeconds` | 2 | Snapshot and poll interval |
| `InpTradingEnabled` | true | `false` = report-only (QuantForge can read but not trade) |
| `InpMaxLots` | 1.0 | Local limit per order, enforced in the terminal |
| `InpAllowedSymbols` | (all) | Local allow-list, e.g. `EURUSD,GBPUSD,XAUUSD` |
| `InpManageAllPositions` | false | If false, modify/close only work on positions QuantForge opened (by magic number) |
| `InpSymbolSuffix` | — | Broker suffix such as `.m`; positions are reported without it |
| `InpMagic` | 20261217 | Magic number for QuantForge trades |
| `InpDeviationPoints` | 20 | Maximum slippage |

These limits are a second line of defence. The platform's risk engine (`src/lib/risk/engine.ts`) runs before any instruction is queued.

## Protocol

### EA → bridge (JSON, `Authorization: Bearer <terminal token>`)

| Request | Body |
| --- | --- |
| `POST /ea/pair` (no auth) | `{code, login, server, company, currency}` → `{terminalId, token}` |
| `POST /ea/snapshot` | `{account, positions, orders, tradeAllowed, eaVersion}` → instruction lines (below) |
| `POST /ea/ack` | `{id, ok, ticket, price, error, data?}` |

### Bridge → EA (plain text; MQL5 has no JSON parser)

```
OK|<bridge time, unix seconds>
<id>|<kind>|<clientOrderId>|<symbol>|<side>|<units>|<orderType>|<price>|<sl>|<tp>|<ticket>|<expiresAt s>|<from ms>|<to ms>
```

`kind` is `open`, `modify`, `close` or `history`. Empty fields mean "not set". For `modify`, an empty SL or TP keeps the current level.

### Platform → bridge (JSON, `Authorization: Bearer <admin token>`)

| Request | Result |
| --- | --- |
| `POST /pairings {userId}` | `{code, expiresAt}` |
| `GET /terminals[?userId=]` | terminal status list |
| `GET /terminals/:id` | status: online, lastSync, tradeAllowed |
| `DELETE /terminals/:id` | revoke |
| `GET /terminals/:id/account` · `/positions` · `/orders` | latest snapshot |
| `GET /terminals/:id/history?from&to` | deals, fetched through the EA |
| `POST /terminals/:id/orders` | `OrderRequest` → `OrderResult` (waits up to 20 s for the EA) |
| `PATCH /terminals/:id/positions/:ticket` | `{stopLoss?, takeProfit?}` |
| `DELETE /terminals/:id/positions/:ticket` | close |
| `GET /terminals/:id/instructions/:iid` | outcome of an instruction that was still pending |

Trading outcomes always return HTTP 200 with `ok: true/false`. HTTP errors mean authentication, validation or bridge problems.

## Safety rules

- **No money movement.** No instruction kind exists for it, and MQL5 cannot withdraw or transfer funds.
- **Tokens:** a 256-bit random token per terminal, stored only as a SHA-256 hash. Revocation takes effect on the next sync.
- **Pairing codes** are single-use and expire after 10 minutes.
- **Expiry:** instructions expire 15 s after queuing. The EA checks the deadline against the bridge clock, so a skewed PC clock does not matter. An instruction that has expired is never redelivered.
- **Exactly-once execution:**
  - `clientOrderId` is idempotent at the bridge.
  - The EA keeps a cache of its last 200 acknowledgements and replays them when an instruction is redelivered.
  - Before opening, the EA looks for an existing position, order or filled history order with the comment `QF:<clientOrderId>`, which protects against duplicates across EA restarts. A few brokers overwrite comments; there only the in-memory cache protects.
- **Offline:** with no snapshot for 10 s, the bridge refuses new instructions (`Terminal is offline`). If the EA cannot reach the bridge, nothing runs. Existing positions keep their broker-side SL/TP, and the EA never closes anything on disconnect.
- **Ack lost after execution:** the platform gets "pending" or "no acknowledgement", and the true result is recorded when the ack arrives. The platform must check positions before retrying, and should retry with the **same** `clientOrderId`.
- **Terminal permissions:** if AutoTrading is off or the account is read-only (investor password), `tradeAllowed` is false and the bridge rejects trades.

## Before the first live use

1. Compile the EA in MetaEditor and fix any compiler messages.
2. Run it on a **demo** account against a bridge on a test domain. Then:
   - pair, open, modify and close;
   - kill the bridge mid-order;
   - restart the terminal;
   - revoke the terminal.
3. Check `ServerToUtcMs`: position times shown in QuantForge should match MT5's times minus the broker's UTC offset.
4. Check symbol suffix handling on the target broker.
