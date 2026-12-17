/** Lightweight SVG equity/drawdown chart. */
export function EquityChart({ points, height = 220 }: { points: { time: number; equity: number }[]; height?: number }) {
  if (points.length < 2) return <div className="text-sm text-muted">Not enough data.</div>;
  const W = 800;
  const H = height;
  const pad = 4;
  const vals = points.map((p) => p.equity);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const x = (i: number) => pad + (i / (points.length - 1)) * (W - 2 * pad);
  const y = (v: number) => pad + (1 - (v - min) / span) * (H - 2 * pad);
  const step = Math.max(1, Math.floor(points.length / 600));
  const pts = points.filter((_, i) => i % step === 0 || i === points.length - 1);
  const idx = (p: (typeof points)[number]) => points.indexOf(p);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${x(idx(p)).toFixed(1)},${y(p.equity).toFixed(1)}`).join("");
  const up = vals[vals.length - 1] >= vals[0];
  const stroke = up ? "var(--accent)" : "var(--bad)";
  const baseline = Number(y(vals[0]).toFixed(1));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} preserveAspectRatio="none" role="img" aria-label="Equity curve">
      <line x1={0} x2={W} y1={baseline} y2={baseline} stroke="var(--line)" strokeDasharray="4 4" />
      <path d={`${line}L${x(points.length - 1).toFixed(1)},${H}L${x(0).toFixed(1)},${H}Z`} fill={stroke} opacity={0.08} />
      <path d={line} fill="none" stroke={stroke} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
