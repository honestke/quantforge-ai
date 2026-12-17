import type { EconomicEvent } from "./calendar";

/**
 * SAMPLE calendar data so the UI and news filters can be exercised before a
 * licensed calendar feed is configured. Not real releases; never shown unlabelled.
 */
export function sampleEvents(base = Date.UTC(2026, 11, 14)): EconomicEvent[] {
  const h = 3_600_000;
  const d = 24 * h;
  const ev = (id: string, title: string, country: string, currency: string, t: number, impact: EconomicEvent["impact"], previous?: string, forecast?: string, actual?: string, description?: string): EconomicEvent => ({
    id, title, country, currency, time: base + t, impact, previous, forecast, actual, description, source: "sample",
  });
  return [
    ev("s1", "CPI y/y", "United States", "USD", 13.5 * h, "high", "3.0%", "2.9%", "3.1%", "Change in consumer prices; key input for Federal Reserve policy."),
    ev("s2", "Retail Sales m/m", "United States", "USD", d + 13.5 * h, "high", "0.4%", "0.3%", "0.1%", "Change in total value of retail sales."),
    ev("s3", "FOMC Rate Decision", "United States", "USD", 2 * d + 19 * h, "high", "4.25%", "4.00%", undefined, "Federal funds target rate and policy statement."),
    ev("s4", "German Flash Manufacturing PMI", "Germany", "EUR", d + 8.5 * h, "medium", "48.2", "48.6", "49.1", "Survey of purchasing managers in manufacturing."),
    ev("s5", "ECB Main Refinancing Rate", "Euro Area", "EUR", 3 * d + 13.25 * h, "high", "2.15%", "2.15%", undefined, "European Central Bank policy rate decision."),
    ev("s6", "BoE Official Bank Rate", "United Kingdom", "GBP", 3 * d + 12 * h, "high", "3.75%", "3.50%", undefined, "Bank of England policy rate decision."),
    ev("s7", "Claimant Count Change", "United Kingdom", "GBP", d + 7 * h, "medium", "22.3K", "18.0K", "29.1K"),
    ev("s8", "BoJ Policy Rate", "Japan", "JPY", 4 * d + 3 * h, "high", "0.50%", "0.75%", undefined),
    ev("s9", "Employment Change", "Australia", "AUD", 3 * d + 0.5 * h, "high", "14.9K", "20.0K", undefined),
    ev("s10", "Crude Oil Inventories", "United States", "USD", 2 * d + 15.5 * h, "medium", "-1.8M", "-1.2M", undefined),
    ev("s11", "Building Permits", "United States", "USD", 13.5 * h + 5 * d, "low", "1.41M", "1.40M", undefined),
    ev("s12", "CPI m/m", "Canada", "CAD", 13.5 * h, "high", "0.2%", "0.1%", "0.0%"),
  ];
}
