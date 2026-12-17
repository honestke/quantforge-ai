import type { ReactNode } from "react";

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="text-muted"><tr>{head.map((h) => <th key={h} className="text-left font-normal py-1 pr-3">{h}</th>)}</tr></thead>
        <tbody className="num">
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className="py-1 pr-3 whitespace-nowrap">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
