export type Impact = "low" | "medium" | "high";

export interface EconomicEvent {
  id: string;
  title: string;
  country: string;
  currency: string;
  /** UTC epoch ms. Display code converts to the user's timezone. */
  time: number;
  impact: Impact;
  previous?: string;
  forecast?: string;
  actual?: string;
  description?: string;
  /** Provider that supplied the record, e.g. "sample", "forexfactory-licensed". */
  source: string;
  sourceUrl?: string;
}

/**
 * A calendar provider must use a documented API, a licensed feed, or another
 * permitted access method. Website scraping is not an accepted implementation.
 */
export interface CalendarProvider {
  id: string;
  name: string;
  /** "available" only when credentials/licence are configured and the feed is reachable. */
  status: "available" | "licence-required" | "not-configured";
  accessMethod: string;
  fetchEvents(from: number, to: number): Promise<EconomicEvent[]>;
}

export interface CalendarFilter {
  currencies?: string[];
  countries?: string[];
  impacts?: Impact[];
  from?: number;
  to?: number;
  text?: string;
}

export function filterEvents(events: EconomicEvent[], f: CalendarFilter): EconomicEvent[] {
  const text = f.text?.trim().toLowerCase();
  return events
    .filter((e) => !f.currencies?.length || f.currencies.includes(e.currency))
    .filter((e) => !f.countries?.length || f.countries.includes(e.country))
    .filter((e) => !f.impacts?.length || f.impacts.includes(e.impact))
    .filter((e) => f.from === undefined || e.time >= f.from)
    .filter((e) => f.to === undefined || e.time <= f.to)
    .filter((e) => !text || e.title.toLowerCase().includes(text))
    .sort((a, b) => a.time - b.time);
}

/** Compare actual vs forecast for numeric releases ("3.2%", "215K", "-0.4"). */
export function surprise(e: EconomicEvent): number | null {
  const parse = (s?: string) => {
    if (!s) return null;
    const m = s.replace(/,/g, "").match(/-?\d+(\.\d+)?/);
    if (!m) return null;
    let n = parseFloat(m[0]);
    if (/k$/i.test(s.trim())) n *= 1e3;
    if (/m$/i.test(s.trim())) n *= 1e6;
    if (/b$/i.test(s.trim())) n *= 1e9;
    return n;
  };
  const a = parse(e.actual);
  const f = parse(e.forecast);
  if (a === null || f === null) return null;
  return a - f;
}

export function formatInZone(time: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(time);
}

// ---------- News-aware trading rules ----------

export type NewsAction = "block-entries" | "pause" | "reduce-size" | "close-positions";

export interface NewsRule {
  id: string;
  impacts: Impact[];
  /** Currencies the rule applies to; empty = currencies of the traded symbol. */
  currencies: string[];
  minutesBefore: number;
  minutesAfter: number;
  action: NewsAction;
  /** Size multiplier when action is "reduce-size". */
  sizeFactor?: number;
}

export interface NewsDecision {
  allowEntry: boolean;
  paused: boolean;
  closePositions: boolean;
  sizeFactor: number;
  triggeredBy: { rule: string; event: string }[];
}

/** Base and quote currencies of an FX-style symbol ("EURUSD" -> ["EUR","USD"]). */
export function symbolCurrencies(symbol: string): string[] {
  const s = symbol.replace(/[^A-Z]/gi, "").toUpperCase();
  return s.length >= 6 ? [s.slice(0, 3), s.slice(3, 6)] : [s];
}

/**
 * Evaluate news rules at a moment in time. Close-positions only fires when a rule
 * explicitly asks for it; a high-impact event alone never forces anything.
 */
export function evaluateNewsRules(
  time: number,
  symbol: string,
  events: EconomicEvent[],
  rules: NewsRule[],
): NewsDecision {
  const d: NewsDecision = { allowEntry: true, paused: false, closePositions: false, sizeFactor: 1, triggeredBy: [] };
  const symCcy = symbolCurrencies(symbol);
  for (const rule of rules) {
    const ccys = rule.currencies.length ? rule.currencies : symCcy;
    for (const e of events) {
      if (!rule.impacts.includes(e.impact) || !ccys.includes(e.currency)) continue;
      const startW = e.time - rule.minutesBefore * 60_000;
      const endW = e.time + rule.minutesAfter * 60_000;
      if (time < startW || time > endW) continue;
      d.triggeredBy.push({ rule: rule.id, event: e.id });
      switch (rule.action) {
        case "block-entries":
          d.allowEntry = false;
          break;
        case "pause":
          d.allowEntry = false;
          d.paused = true;
          break;
        case "reduce-size":
          d.sizeFactor = Math.min(d.sizeFactor, rule.sizeFactor ?? 0.5);
          break;
        case "close-positions":
          d.allowEntry = false;
          d.closePositions = true;
          break;
      }
    }
  }
  return d;
}
