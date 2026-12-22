"use client";

import { peso } from "@/lib/pos";

const countFormat = new Intl.NumberFormat("en-PH");
export function OverviewMetricValue({ value, currency, trend }: {
  value: number;
  currency?: boolean;
  trend?: { values: number[]; label: string };
}) {
  const formatted = currency ? peso(value) : countFormat.format(value);

  return <strong className="overview-metric-value">
    <span className="overview-metric-number">{formatted}</span>
    {trend && trend.values.some(amount => amount !== trend.values[0]) && <Sparkline values={trend.values} label={trend.label} />}
  </strong>;
}

function Sparkline({ values, label }: { values: number[]; label: string }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const points = values.map((value, i) => [
    3 + (i * 94) / (values.length - 1),
    max === min ? 18 : 30 - ((value - min) * 24) / (max - min),
  ]);
  const path = points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  const [lastX, lastY] = points[points.length - 1];
  return <svg className="overview-sparkline" viewBox="0 0 100 36" role="img" aria-label={label}>
    <title>{label}</title>
    <path className="overview-sparkline-fill" d={`M3,34 L${path.replaceAll(" ", " L")} L97,34 Z`} fill="currentColor" />
    <polyline points={path} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx={lastX} cy={lastY} r="2.4" fill="currentColor" />
  </svg>;
}
