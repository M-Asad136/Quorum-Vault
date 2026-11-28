import { motion, useReducedMotion } from "motion/react";

/** Dense bar strip: one bar per value, optional highlighted indices. */
export function BarStrip({ values, highlight = {}, height = 180, label, yLabel }) {
  const reduce = useReducedMotion();
  const max = Math.max(...values, 1e-9);
  const w = 640;
  const bw = w / values.length;
  return (
    <figure className="grid gap-2">
      <svg viewBox={`0 0 ${w} ${height + 24}`} className="w-full" role="img" aria-label={label}>
        <line x1="0" x2={w} y1={height} y2={height} stroke="var(--line-strong)" />
        {values.map((v, i) => {
          const h = Math.max(1, (v / max) * (height - 8));
          const hl = highlight[i];
          return (
            <motion.rect
              key={i}
              x={i * bw + bw * 0.12}
              width={Math.max(0.6, bw * 0.76)}
              y={height - h}
              height={h}
              fill={hl === "actual" ? "var(--ok)" : hl === "guess" ? "var(--accent)" : "var(--faint)"}
              opacity={hl ? 1 : 0.55}
              initial={reduce ? false : { scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.5, delay: reduce ? 0 : (i / values.length) * 0.6 }}
              style={{ originY: `${height}px` }}
            />
          );
        })}
        {yLabel && (
          <text x="4" y="12" className="fill-faint font-mono text-[11px]">
            {yLabel}
          </text>
        )}
      </svg>
      {label && <figcaption className="text-xs text-faint">{label}</figcaption>}
    </figure>
  );
}

/** Multi-series line chart with labelled points. */
export function LineChart({ series, xLabel, yLabel, height = 240, format = (v) => v }) {
  const reduce = useReducedMotion();
  const W = 640, P = { l: 52, r: 16, t: 16, b: 36 };
  const xs = series.flatMap((s) => s.points.map((p) => p.x));
  const ys = series.flatMap((s) => s.points.map((p) => p.y));
  const xmin = Math.min(...xs), xmax = Math.max(...xs);
  const ymax = Math.max(...ys) * 1.1 || 1;
  const sx = (x) => P.l + ((x - xmin) / (xmax - xmin || 1)) * (W - P.l - P.r);
  const sy = (y) => height - P.b - (y / ymax) * (height - P.t - P.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * ymax);
  const colors = ["var(--accent)", "var(--ink)", "var(--faint)", "var(--ok)"];
  return (
    <figure className="grid gap-3">
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-label={`${yLabel} by ${xLabel}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={sy(t)} y2={sy(t)} stroke="var(--line)" />
            <text x={P.l - 8} y={sy(t) + 4} textAnchor="end" className="fill-faint font-mono text-[10.5px]">
              {format(t)}
            </text>
          </g>
        ))}
        {[...new Set(xs)].map((x) => (
          <text key={x} x={sx(x)} y={height - P.b + 18} textAnchor="middle" className="fill-faint font-mono text-[10.5px]">
            {x}
          </text>
        ))}
        <text x={W - P.r} y={height - 4} textAnchor="end" className="fill-muted text-[11px]">
          {xLabel}
        </text>
        {series.map((s, si) => (
          <g key={s.name}>
            <motion.polyline
              points={s.points.map((p) => `${sx(p.x)},${sy(p.y)}`).join(" ")}
              fill="none"
              stroke={colors[si % colors.length]}
              strokeWidth="2.25"
              strokeLinejoin="round"
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1, delay: si * 0.15 }}
            />
            {s.points.map((p) => (
              <circle key={p.x} cx={sx(p.x)} cy={sy(p.y)} r="3.5" fill="var(--surface)" stroke={colors[si % colors.length]} strokeWidth="2" />
            ))}
          </g>
        ))}
      </svg>
      <figcaption className="flex flex-wrap gap-4 text-xs text-muted">
        {series.map((s, si) => (
          <span key={s.name} className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full" style={{ background: colors[si % colors.length] }} />
            {s.name}
          </span>
        ))}
        <span className="text-faint">y: {yLabel}</span>
      </figcaption>
    </figure>
  );
}
