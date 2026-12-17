/**
 * Starts the QuantForge MT5 bridge.
 *
 *   BRIDGE_ADMIN_TOKEN=<long random secret> npm run bridge
 *
 * Environment:
 *   BRIDGE_ADMIN_TOKEN  required, ≥ 24 chars; the platform uses it as MT5_BRIDGE_TOKEN
 *   BRIDGE_PORT         default 8787
 *   BRIDGE_HOST         default 127.0.0.1 (put a TLS reverse proxy in front)
 *   BRIDGE_DATA_FILE    default bridge/.data/bridge.json
 */
import { createBridgeServer } from "./server.ts";
import { BridgeStore } from "./store.ts";

const adminToken = process.env.BRIDGE_ADMIN_TOKEN ?? "";
if (adminToken.length < 24) {
  console.error("Set BRIDGE_ADMIN_TOKEN to a random secret of at least 24 characters.");
  process.exit(1);
}

const port = Number(process.env.BRIDGE_PORT ?? 8787);
const host = process.env.BRIDGE_HOST ?? "127.0.0.1";
const store = new BridgeStore({ dataFile: process.env.BRIDGE_DATA_FILE ?? "bridge/.data/bridge.json" });

setInterval(() => store.expireStale(), 5_000).unref();

createBridgeServer({ adminToken, store }).listen(port, host, () => {
  console.log(`QuantForge MT5 bridge listening on http://${host}:${port}`);
});
