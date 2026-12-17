"use client";

import { useMemo, useState } from "react";
import { Badge, Card, Notice } from "@/components/ui";
import { filterEvents, formatInZone, surprise, type EconomicEvent, type Impact } from "@/lib/news/calendar";
import { sampleEvents } from "@/lib/news/sample-events";

const ZONES = ["UTC", "Africa/Nairobi", "Europe/London", "America/New_York", "Asia/Tokyo", "Australia/Sydney"];
const IMPACT_COLOR = { high: "red", medium: "amber", low: "gray" } as const;

const PROVIDERS = [
  { name: "Forex Factory calendar", status: "Licence required", note: "Integrate only through a permitted feed or written licence. The website is not scraped or redistributed." },
  { name: "Trading Economics API", status: "Not configured", note: "Commercial API with calendar and actual/forecast values." },
  { name: "Finnhub economic calendar", status: "Not configured", note: "API key; check redistribution terms per plan." },
  { name: "Central bank & statistics agency releases", status: "Planned", note: "Official primary sources (BLS, Eurostat, ONS…) for actual values." },
];

export function NewsCentre() {
  const all = useMemo(() => sampleEvents(), []);
  const [zone, setZone] = useState("UTC");
  const [impacts, setImpacts] = useState<Impact[]>(["high", "medium"]);
  const [ccy, setCcy] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [selected, setSelected] = useState<EconomicEvent | null>(null);
  const currencies = [...new Set(all.map((e) => e.currency))].sort();
  const events = filterEvents(all, { impacts, currencies: ccy, text });
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  return (
    <div className="space-y-4">
      <Notice>Sample calendar: these events illustrate the data model and filters; they are not real releases. Connect a licensed provider below for live data.</Notice>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card title="Economic calendar">
          <div className="mb-3 flex flex-wrap items-center gap-3 text-xs">
            <select value={zone} onChange={(e) => setZone(e.target.value)}>{ZONES.map((z) => <option key={z}>{z}</option>)}</select>
            {(["high", "medium", "low"] as Impact[]).map((i) => (
              <label key={i} className="flex items-center gap-1"><input type="checkbox" checked={impacts.includes(i)} onChange={() => setImpacts(toggle(impacts, i))} />{i}</label>
            ))}
            <input placeholder="Search events" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <div className="mb-3 flex flex-wrap gap-1 text-xs">
            {currencies.map((c) => (
              <button key={c} onClick={() => setCcy(toggle(ccy, c))} className={`rounded border px-2 py-0.5 ${ccy.includes(c) ? "border-accent text-accent" : "border-line text-muted"}`}>{c}</button>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-muted"><tr>{["Time", "Ccy", "Impact", "Event", "Actual", "Forecast", "Previous", "Surprise"].map((h) => <th key={h} className="py-1 pr-3 text-left font-normal">{h}</th>)}</tr></thead>
              <tbody>
                {events.map((e) => {
                  const s = surprise(e);
                  return (
                    <tr key={e.id} onClick={() => setSelected(e)} className={`border-t border-line cursor-pointer hover:bg-panel-2 ${selected?.id === e.id ? "bg-panel-2" : ""}`}>
                      <td className="py-1.5 pr-3 num whitespace-nowrap">{formatInZone(e.time, zone)}</td>
                      <td className="pr-3">{e.currency}</td>
                      <td className="pr-3"><Badge color={IMPACT_COLOR[e.impact]}>{e.impact}</Badge></td>
                      <td className="pr-3 min-w-44">{e.title}</td>
                      <td className="pr-3 num">{e.actual ?? "—"}</td>
                      <td className="pr-3 num text-muted">{e.forecast ?? "—"}</td>
                      <td className="pr-3 num text-muted">{e.previous ?? "—"}</td>
                      <td className={`pr-3 num ${s === null ? "text-muted" : s > 0 ? "text-accent" : s < 0 ? "text-bad" : ""}`}>{s === null ? "—" : `${s > 0 ? "+" : ""}${+s.toFixed(3)}`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {events.length === 0 && <p className="py-4 text-center text-xs text-muted">No events match these filters.</p>}
          </div>
        </Card>

        <div className="space-y-4">
          <Card title="Event detail">
            {selected ? (
              <div className="space-y-2 text-sm">
                <div className="font-medium">{selected.title} · {selected.country}</div>
                <div className="text-xs text-muted">{formatInZone(selected.time, zone)} ({zone}) · source: {selected.source}</div>
                <div className="text-xs"><span className="text-muted">Reported: </span>{selected.description ?? "No description supplied by the provider."}</div>
                <div className="rounded-md border border-accent-2/30 bg-accent-2/5 p-2 text-xs">
                  <div className="text-accent-2 mb-1">AI interpretation (not yet connected)</div>
                  The news assistant will summarise the release, compare actual against forecast and list related instruments, with source links. Its output is labelled as interpretation, separate from reported facts, and never presented as a guaranteed outcome.
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted">Select an event.</p>
            )}
          </Card>
          <Card title="Data providers">
            <ul className="space-y-2 text-xs">
              {PROVIDERS.map((p) => (
                <li key={p.name}>
                  <div className="flex justify-between"><span className="font-medium">{p.name}</span><Badge color="amber">{p.status}</Badge></div>
                  <div className="text-muted">{p.note}</div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
