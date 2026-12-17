import type { ReplayState } from "./session";

/**
 * Replay sessions are kept in the browser (localStorage) so practice works
 * without an account. Each session records exactly which candles it used
 * (symbol, interval, end time and count) so it can be resumed on the same data.
 */
export interface SavedSession {
  id: string;
  name: string;
  symbol: string;
  interval: string;
  /** First replayed candle (ms). */
  startTime: number;
  /** Data window: `count` candles ending at `end`. */
  end: number;
  count: number;
  state: ReplayState;
  createdAt: number;
  updatedAt: number;
}

export const SESSIONS_KEY = "qf.replay.sessions.v1";
const KEY = SESSIONS_KEY;

export function loadSessions(): SavedSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as SavedSession[]) : [];
    return Array.isArray(list) ? list.sort((a, b) => b.updatedAt - a.updatedAt) : [];
  } catch {
    return [];
  }
}

const listeners = new Set<() => void>();
const write = (list: SavedSession[]) => {
  window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, 100)));
  listeners.forEach((l) => l());
};

export function saveSession(s: SavedSession) {
  write([s, ...loadSessions().filter((x) => x.id !== s.id)]);
}

export function deleteSession(id: string) {
  write(loadSessions().filter((x) => x.id !== id));
}

/** For useSyncExternalStore: notified on changes in this tab and others. */
export function subscribeSessions(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export const sessionsSnapshot = () => window.localStorage.getItem(KEY) ?? "[]";

export function newSessionId() {
  return `S${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
