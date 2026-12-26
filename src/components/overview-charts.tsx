"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { addDays, formatDate } from "@/lib/booking";
import {
  calendarRange, calendarTrends, chartDates, collectionScale, overviewWeek, type TrendPeriod, type TrendPoint,
} from "@/lib/overview-trends";
import { peso, type PosData } from "@/lib/pos";
import styles from "./overview-charts.module.css";

const axisNumber = new Intl.NumberFormat("en-PH", { notation: "compact", maximumFractionDigits: 2 });
const shortDate = (date: string) => formatDate(date, { month: "short", day: "numeric" });
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const x = (i: number) => i * 100 + 50;
const periods = { weekly: "Weekly", monthly: "Monthly", yearly: "Yearly" } as const;
const totals = { weekly: "7-day total", monthly: "Month total", yearly: "Year total" };

function axisLabels(date: string, period: TrendPeriod) {
  const dates = chartDates(date, period);
  return dates.map((day, i) => {
    if (period === "yearly") {
      return { tick: formatDate(day, { month: "short" }), detail: formatDate(day, { month: "long", year: "numeric" }) };
    }
    if (period === "monthly") {
      const last = addDays(dates[i + 1] ?? calendarRange(date, "monthly").end, -1);
      const start = Number(day.slice(-2));
      const end = Number(last.slice(-2));
      const tick = start === end ? String(start) : `${start}–${end}`;
      return { tick, detail: `${formatDate(day, { month: "short" })} ${tick}` };
    }
    return { tick: formatDate(day, { weekday: "short" }), detail: formatDate(day, { weekday: "short", month: "short", day: "numeric" }) };
  });
}

function CollectionLine({ values, active }: { values: number[]; active: number }) {
  const gradient = useId();
  const { ticks, y } = collectionScale(values);
  const flat = values.every(value => value === 0);
  // Horizontal handles keep each curve within its two measured values.
  const path = values.map((value, i) => i === 0 ? `M${x(i)},${y(value)}` :
    `C${x(i) - 60},${y(values[i - 1])} ${x(i) - 40},${y(value)} ${x(i)},${y(value)}`).join(" ");
  return <div className={styles.line} aria-hidden="true">
    {ticks.filter(tick => !flat || tick === 0).map(tick =>
      <div key={tick} className={styles.grid} style={{ top: y(tick) + "%" }} data-zero={tick === 0}>
        <span>{tick < 0 ? "−" : ""}₱{axisNumber.format(Math.abs(tick) / 100)}</span>
      </div>)}
    {flat && <span className={styles.empty}>₱0 across this period</span>}
    <svg viewBox={`0 0 ${values.length * 100} 100`} preserveAspectRatio="none" className={styles.plot}>
      <defs>
        <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".3" />
          <stop offset="100%" stopColor="currentColor" stopOpacity=".025" />
        </linearGradient>
      </defs>
      <path d={`${path} L${x(values.length - 1)},${y(0)} L50,${y(0)} Z`} fill={`url(#${gradient})`} />
      <path d={path} stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"
        fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
    {values.map((value, i) =>
      <span key={i} className={styles.point} data-active={i === active}
        style={{ left: x(i) / values.length + "%", top: y(value) + "%" }} />)}
  </div>;
}

function ReservationBars({ values, active }: { values: number[]; active: number }) {
  const max = Math.max(1, ...values);
  return <div className={styles.bars} aria-hidden="true">
    {values.every(value => value === 0) && <span className={styles.empty}>No confirmed reservations</span>}
    {values.map((value, i) => <div key={i} className={styles.bar} data-active={i === active}
      style={{ height: (value / max * 100) + "%" }}>
      <span>{value}</span>
    </div>)}
  </div>;
}

type ChartProps = { data: PosData; date: string; demo: boolean };

export function OverviewCharts(props: ChartProps) {
  const { date } = props;
  const [period, setPeriod] = useState<TrendPeriod>("weekly");
  const [metric, setMetric] = useState<"net" | "retail">("net");
  const range = period === "weekly" ? shortDate(addDays(date, -6)) + " – " + shortDate(date)
    : period === "monthly" ? formatDate(date, { month: "long", year: "numeric" }) : date.slice(0, 4);
  if (!props.data.ready) return null;
  return <section className={`console-panel ${styles.charts}`} aria-label={`${periods[period]} trends, ${range}`}
    data-period={period}>
    <div className={styles.toolbar}>
      <div className={styles.period}><strong>Performance</strong><span>{range}</span></div>
      <div className={styles.switcher} role="group" aria-label="Chart period">
        {(Object.keys(periods) as TrendPeriod[]).map(key =>
          <button key={key} type="button" aria-pressed={period === key} onClick={() => setPeriod(key)}>
            {periods[key]}
          </button>)}
      </div>
    </div>
    <TrendPlots key={period + date} {...props} period={period} metric={metric} setMetric={setMetric} />
  </section>;
}

function TrendPlots({ data, date, demo, period, metric, setMetric }: ChartProps & {
  period: TrendPeriod; metric: "net" | "retail"; setMetric: (value: "net" | "retail") => void;
}) {
  const [remote, setRemote] = useState<TrendPoint[] | null>();
  const [retry, setRetry] = useState(0);
  const labels = useMemo(() => axisLabels(date, period), [date, period]);
  const local = useMemo(() => {
    if (period === "weekly") return overviewWeek(data, date, demo);
    if (demo) return calendarTrends(date, period, {
      payments: data.payments, refunds: data.refunds,
      sales: data.sales.filter(s => s.kind === "retail"),
      bookings: data.bookings.filter(b => b.status === "confirmed"),
    });
  }, [period, data, date, demo]);

  useEffect(() => {
    if (demo || period === "weekly") return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/staff/overview-trends?date=${date}&period=${period}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const points = await response.json();
        if (!Array.isArray(points) || points.length !== labels.length) throw new Error();
        if (!controller.signal.aborted) setRemote(points);
      } catch {
        if (!controller.signal.aborted) setRemote(null);
      }
    }
    load();
    return () => controller.abort();
  }, [date, period, demo, labels, retry, data]);

  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const active = hover ?? pinned;
  const series = local === undefined ? remote : local;
  if (series === undefined) return <div className={styles.message} role="status">Loading {period} trends…</div>;
  if (series === null) return <div className={styles.message} role="status">
    {periods[period]} trends are unavailable.
    {period !== "weekly" && <button type="button" className="text-link" onClick={() => {
      setRemote(undefined);
      setRetry(value => value + 1);
    }}>Try again</button>}
  </div>;
  const highlight = active ?? series.findLastIndex(point => point.day <= date);
  const moneyLabel = metric === "net" ? "Net collections" : "Retail sales";
  return <div className={styles.plots}
    data-empty={series.every(d => d.net === 0 && d.retail === 0 && d.reservations === 0)}
    onKeyDown={event => { if (event.key === "Escape") { setPinned(null); setHover(null); } }}>
    {([metric, "reservations"] as const).map(key => {
      const currency = key !== "reservations";
      const values = series.map(entry => entry[key]);
      const value = sum(values);
      const title = currency ? moneyLabel : "Confirmed reservations";
      return <div key={currency ? "sales" : "bookings"} className={styles.chart}>
        <div className={styles.heading}>
          {currency ? <label className={styles.picker}>
            {title} <ChevronDown size={16} aria-hidden="true" />
            <select aria-label="Financial trend" value={metric} onChange={event => setMetric(event.target.value as typeof metric)}>
              <option value="net">Net collections</option>
              <option value="retail">Retail sales</option>
            </select>
          </label> : <h2>{title}</h2>}
        </div>
        <div className={styles.total}>
          <strong>{currency ? peso(value) : value.toLocaleString("en-PH")}</strong>
          <span>{totals[period]}</span>
        </div>
        <div className={styles.area} data-currency={currency}>
          {currency ? <CollectionLine values={values} active={highlight} /> : <ReservationBars values={values} active={highlight} />}
          {active !== null && <div className={styles.tooltip} key={active} aria-hidden="true"
            style={active < values.length / 2
              ? { left: `min(${x(active) / values.length}% + 18px, 100% - 112px)` }
              : { right: `min(${100 - x(active) / values.length}% + 18px, 100% - 112px)` }}>
            {labels[active].detail}<b>{currency ? peso(values[active]) : values[active]}</b>
          </div>}
          <div className={styles.days} onPointerLeave={() => setHover(null)}>
            {series.map(({ day }, i) => <button type="button" key={day}
              aria-label={`${labels[i].detail}, ${title}, ${currency ? peso(values[i]) : values[i]}`}
              data-active={active === i} aria-pressed={pinned === i}
              onPointerEnter={event => { if (event.pointerType === "mouse") setHover(i); }}
              onFocus={event => { if (event.target.matches(":focus-visible")) setHover(i); }}
              onBlur={() => setHover(null)}
              onClick={() => { setHover(null); setPinned(pinned === i ? null : i); }}>
              <span>{labels[i].tick}</span>
            </button>)}
          </div>
        </div>
      </div>;
    })}
  </div>;
}
